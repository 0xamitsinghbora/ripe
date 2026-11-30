import { and, desc, eq, gt, isNull, sql } from "drizzle-orm";
import type { AccountInfo, AuthProvider, AuthTokens, SignInResponse } from "../../../shared/api";
import type { Mailer } from "../auth/email";
import type { IdTokenVerifier, VerifiedIdentity } from "../auth/idTokens";
import { issueTokens, newEmailCode, revokeAllSessions, safeEqual, sha256 } from "../auth/tokens";
import { first, one, type Db } from "../db/client";
import { emailCodes, identities, users } from "../db/schema";
import { ApiError } from "../http";

const CODE_TTL_MS = 10 * 60 * 1000;
const MAX_CODE_ATTEMPTS = 5;
const MAX_CODES_PER_HOUR = 5;

/**
 * Accounts and sign-in.
 *
 * Every install starts as a guest (no email, no identity) so onboarding and
 * logging work before anyone signs in. Signing in with Apple, Google or an
 * emailed code then links that identity to the guest, or switches the device
 * to the account that already owns it.
 */
export function createAccountService(deps: {
  db: Db;
  jwtSecret: string;
  mailer: Mailer;
  verifyIdToken: IdTokenVerifier;
}) {
  const { db, jwtSecret, mailer, verifyIdToken } = deps;

  async function account(userId: string): Promise<AccountInfo> {
    const user = first(await db.select().from(users).where(eq(users.id, userId)).limit(1));
    if (!user) throw new ApiError("unauthorized", "Account no longer exists");
    const linked = await db
      .select({ provider: identities.provider })
      .from(identities)
      .where(eq(identities.userId, userId));
    return {
      id: user.id,
      email: user.email,
      providers: [...new Set(linked.map((row) => row.provider as AuthProvider))],
      createdAt: user.createdAt.getTime(),
    };
  }

  /**
   * Whether the current account can take on this proof instead of a new
   * account being made: it has no email yet, and for an Apple / Google proof
   * no identity either (one person, one provider login per account).
   */
  async function canAdopt(userId: string, withIdentity: boolean): Promise<boolean> {
    const user = first(await db.select().from(users).where(eq(users.id, userId)).limit(1));
    if (!user || user.email !== null) return false;
    if (!withIdentity) return true;
    const linked = first(
      await db.select({ userId: identities.userId }).from(identities).where(eq(identities.userId, userId)).limit(1)
    );
    return !linked;
  }

  async function attachIdentity(userId: string, identity: VerifiedIdentity | undefined): Promise<void> {
    if (!identity) return;
    await db
      .insert(identities)
      .values({ provider: identity.provider, subject: identity.subject, userId, email: identity.email })
      .onConflictDoNothing();
  }

  /**
   * Decides which account a proven identity signs in to.
   *
   * 1. The Apple / Google identity is already linked: its account.
   * 2. The verified email belongs to an account: that one (and the identity is
   *    linked to it, so Google and the emailed code reach the same data).
   * 3. The device is on a guest: the guest is upgraded in place.
   *    (An Apple account with no email can also add one by code.)
   * 4. Otherwise a new account.
   */
  async function resolve(
    proof: { email: string | null; identity?: VerifiedIdentity },
    currentUserId: string | null
  ): Promise<SignInResponse> {
    const { email, identity } = proof;
    let userId: string | undefined;

    if (identity) {
      const row = first(
        await db
          .select({ userId: identities.userId })
          .from(identities)
          .where(and(eq(identities.provider, identity.provider), eq(identities.subject, identity.subject)))
          .limit(1)
      );
      userId = row?.userId;
    }
    if (!userId && email) {
      const owner = first(await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1));
      if (owner) {
        userId = owner.id;
        await attachIdentity(userId, identity);
      }
    }

    let mode: SignInResponse["mode"];
    if (userId) {
      mode = userId === currentUserId ? "same" : "switched";
    } else if (currentUserId && (await canAdopt(currentUserId, identity !== undefined))) {
      userId = currentUserId;
      if (email) await db.update(users).set({ email }).where(eq(users.id, userId));
      await attachIdentity(userId, identity);
      mode = "linked";
    } else {
      userId = one(await db.insert(users).values({ email }).returning({ id: users.id })).id;
      await attachIdentity(userId, identity);
      mode = "switched";
    }

    return {
      mode,
      account: await account(userId),
      tokens: await issueTokens(db, jwtSecret, userId),
    };
  }

  return {
    account,

    async createGuest(): Promise<{ account: AccountInfo; tokens: AuthTokens }> {
      const user = one(await db.insert(users).values({}).returning());
      return {
        account: { id: user.id, email: null, providers: [], createdAt: user.createdAt.getTime() },
        tokens: await issueTokens(db, jwtSecret, user.id),
      };
    },

    async startEmail(rawEmail: string): Promise<void> {
      const email = normalizeEmail(rawEmail);
      const hourAgo = new Date(Date.now() - 60 * 60 * 1000);
      const { count } = one(
        await db
          .select({ count: sql<number>`count(*)::int` })
          .from(emailCodes)
          .where(and(eq(emailCodes.email, email), gt(emailCodes.createdAt, hourAgo)))
      );
      if (count >= MAX_CODES_PER_HOUR) {
        throw new ApiError("rate_limited", "Too many codes requested. Try again later.");
      }

      const code = newEmailCode();
      await db.insert(emailCodes).values({
        email,
        codeHash: codeHash(jwtSecret, email, code),
        expiresAt: new Date(Date.now() + CODE_TTL_MS),
      });
      await mailer(email, code);
    },

    /**
     * Checks a code and returns tokens for the resulting account.
     *
     * @param currentUserId The signed-in (usually guest) account, if any.
     */
    async verifyEmail(
      rawEmail: string,
      code: string,
      currentUserId: string | null
    ): Promise<SignInResponse> {
      const email = normalizeEmail(rawEmail);
      const pending = first(
        await db
          .select()
          .from(emailCodes)
          .where(
            and(eq(emailCodes.email, email), isNull(emailCodes.consumedAt), gt(emailCodes.expiresAt, new Date()))
          )
          .orderBy(desc(emailCodes.createdAt))
          .limit(1)
      );

      if (!pending || pending.attempts >= MAX_CODE_ATTEMPTS) {
        throw new ApiError("invalid_code", "That code has expired. Request a new one.");
      }
      if (!safeEqual(pending.codeHash, codeHash(jwtSecret, email, code.trim()))) {
        await db
          .update(emailCodes)
          .set({ attempts: sql`${emailCodes.attempts} + 1` })
          .where(eq(emailCodes.id, pending.id));
        throw new ApiError("invalid_code", "That code is not right.");
      }
      await db.update(emailCodes).set({ consumedAt: new Date() }).where(eq(emailCodes.id, pending.id));

      return resolve({ email }, currentUserId);
    },

    /**
     * Signs in with an ID token from native Apple / Google sign-in.
     *
     * @param currentUserId The signed-in (usually guest) account, if any.
     */
    async signInWithProvider(
      provider: AuthProvider,
      idToken: string,
      nonce: string | undefined,
      currentUserId: string | null
    ): Promise<SignInResponse> {
      const identity = await verifyIdToken(provider, idToken, { nonce });
      // An unverified address can't prove ownership of an existing account.
      const email = identity.emailVerified ? identity.email : null;
      return resolve({ email, identity }, currentUserId);
    },

    async deleteAccount(userId: string): Promise<void> {
      await revokeAllSessions(db, userId);
      // Records, tokens and photo rows cascade.
      await db.delete(users).where(eq(users.id, userId));
    },
  };
}

export type AccountService = ReturnType<typeof createAccountService>;

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function codeHash(secret: string, email: string, code: string): string {
  return sha256(`${secret}:${email}:${code}`);
}

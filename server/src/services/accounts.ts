import { and, desc, eq, gt, isNull, sql } from "drizzle-orm";
import type { AccountInfo, AuthTokens, EmailVerifyResponse } from "../../../shared/api";
import type { Mailer } from "../auth/email";
import { issueTokens, newEmailCode, revokeAllSessions, safeEqual, sha256 } from "../auth/tokens";
import { first, one, type Db } from "../db/client";
import { emailCodes, users } from "../db/schema";
import { ApiError } from "../http";

const CODE_TTL_MS = 10 * 60 * 1000;
const MAX_CODE_ATTEMPTS = 5;
const MAX_CODES_PER_HOUR = 5;

/**
 * Accounts and sign-in.
 *
 * Every install starts as a guest (no email) so onboarding and logging work
 * before anyone types an address. Verifying an email then links it to the
 * guest, or switches the device to the account that already owns it.
 */
export function createAccountService(deps: { db: Db; jwtSecret: string; mailer: Mailer }) {
  const { db, jwtSecret, mailer } = deps;

  async function account(userId: string): Promise<AccountInfo> {
    const user = first(await db.select().from(users).where(eq(users.id, userId)).limit(1));
    if (!user) throw new ApiError("unauthorized", "Account no longer exists");
    return { id: user.id, email: user.email, createdAt: user.createdAt.getTime() };
  }

  return {
    account,

    async createGuest(): Promise<{ account: AccountInfo; tokens: AuthTokens }> {
      const user = one(await db.insert(users).values({}).returning());
      return {
        account: { id: user.id, email: null, createdAt: user.createdAt.getTime() },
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
    ): Promise<EmailVerifyResponse> {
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

      const owner = first(await db.select().from(users).where(eq(users.email, email)).limit(1));

      let userId: string;
      let mode: EmailVerifyResponse["mode"];
      if (owner?.id === currentUserId) {
        userId = owner.id;
        mode = "same";
      } else if (owner) {
        userId = owner.id;
        mode = "switched";
      } else {
        const current = currentUserId
          ? first(await db.select().from(users).where(eq(users.id, currentUserId)).limit(1))
          : undefined;
        if (current?.email === null) {
          await db.update(users).set({ email }).where(eq(users.id, current.id));
          userId = current.id;
          mode = "linked";
        } else {
          const created = one(await db.insert(users).values({ email }).returning());
          userId = created.id;
          mode = "switched";
        }
      }

      return {
        mode,
        account: await account(userId),
        tokens: await issueTokens(db, jwtSecret, userId),
      };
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

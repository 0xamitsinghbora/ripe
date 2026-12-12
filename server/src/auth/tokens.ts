import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import { sign, verify } from "hono/jwt";
import type { AuthTokens } from "../../../shared/api";
import { first, type Db } from "../db/client";
import { refreshTokens } from "../db/schema";
import { ApiError } from "../http";

const ACCESS_TOKEN_TTL_S = 15 * 60;
const REFRESH_TOKEN_TTL_MS = 90 * 24 * 60 * 60 * 1000;

export function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

/** A six-digit sign-in code, uniformly distributed. */
export function newEmailCode(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, "0");
}

/**
 * Issues an access token (stateless JWT) and a refresh token (opaque, stored
 * hashed so a database leak does not leak live sessions).
 */
export async function issueTokens(db: Db, secret: string, userId: string): Promise<AuthTokens> {
  const nowS = Math.floor(Date.now() / 1000);
  const expS = nowS + ACCESS_TOKEN_TTL_S;
  const accessToken = await sign({ sub: userId, iat: nowS, exp: expS, typ: "access" }, secret, "HS256");

  const refreshToken = randomBytes(32).toString("base64url");
  await db.insert(refreshTokens).values({
    userId,
    tokenHash: sha256(refreshToken),
    expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
  });

  return { accessToken, accessTokenExpiresAt: expS * 1000, refreshToken };
}

/** Returns the user id in a valid access token, or throws 401. */
export async function verifyAccessToken(secret: string, token: string): Promise<string> {
  try {
    const payload = await verify(token, secret, "HS256");
    if (payload.typ !== "access" || typeof payload.sub !== "string") throw new Error("wrong type");
    return payload.sub;
  } catch {
    throw new ApiError("unauthorized", "Invalid or expired access token");
  }
}

/**
 * Exchanges a refresh token for a new pair, revoking the old one (rotation).
 *
 * Presenting an already-revoked token means it was copied: every session of
 * that user is revoked, forcing a fresh sign-in on all devices.
 */
export async function rotateRefreshToken(
  db: Db,
  secret: string,
  refreshToken: string
): Promise<{ userId: string; tokens: AuthTokens }> {
  const row = first(
    await db
      .select()
      .from(refreshTokens)
      .where(eq(refreshTokens.tokenHash, sha256(refreshToken)))
      .limit(1)
  );

  if (!row) throw new ApiError("unauthorized", "Unknown refresh token");

  if (row.revokedAt) {
    await revokeAllSessions(db, row.userId);
    throw new ApiError("unauthorized", "Refresh token reused; signed out everywhere");
  }
  if (row.expiresAt.getTime() < Date.now()) {
    throw new ApiError("unauthorized", "Refresh token expired");
  }

  const revoked = await db
    .update(refreshTokens)
    .set({ revokedAt: new Date() })
    .where(and(eq(refreshTokens.id, row.id), isNull(refreshTokens.revokedAt)))
    .returning({ id: refreshTokens.id });
  // Lost a race with a concurrent refresh of the same token.
  if (revoked.length === 0) throw new ApiError("unauthorized", "Refresh token already used");

  return { userId: row.userId, tokens: await issueTokens(db, secret, row.userId) };
}

export async function revokeRefreshToken(db: Db, refreshToken: string): Promise<void> {
  await db
    .update(refreshTokens)
    .set({ revokedAt: new Date() })
    .where(and(eq(refreshTokens.tokenHash, sha256(refreshToken)), isNull(refreshTokens.revokedAt)));
}

export async function revokeAllSessions(db: Db, userId: string): Promise<void> {
  await db
    .update(refreshTokens)
    .set({ revokedAt: new Date() })
    .where(and(eq(refreshTokens.userId, userId), isNull(refreshTokens.revokedAt)));
}

import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { and, eq, gt, isNull, or } from "drizzle-orm";
import { MCP_SCOPES, type McpScope } from "../../../shared/mcp";
import type { Db } from "../db/client";
import { mcpOauthClients, mcpOauthTokens } from "../db/schema";
import type { ValkeyClient } from "../services/valkey";

export const OAUTH_CODE_TTL_SEC = 60;
export const ACCESS_TOKEN_TTL_SEC = 3600; // 1h
export const REFRESH_TOKEN_TTL_SEC = 30 * 24 * 3600; // 30d
export const TOKEN_CACHE_TTL_SEC = 60;

export type OAuthAuthCodePayload = {
  userId: string;
  clientId: string;
  redirectUri: string;
  scopes: McpScope[];
  codeChallenge: string;
};

export type VerifiedMcpToken = {
  tokenId: string;
  userId: string;
  clientId: string;
  scopes: McpScope[];
  accessExpiresAt: string;
};

export function hashToken(raw: string): string {
  return createHash("sha256").update(raw).digest("hex");
}

export function generateOpaqueToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

export function computePkceS256(verifier: string): string {
  return createHash("sha256").update(verifier).digest("base64url");
}

export function verifyPkceS256(verifier: string, challenge: string): boolean {
  if (verifier.length < 43 || verifier.length > 128) return false;
  if (!/^[A-Za-z0-9\-._~]+$/.test(verifier)) return false;
  const computed = Buffer.from(computePkceS256(verifier), "utf8");
  const expected = Buffer.from(challenge, "utf8");
  if (computed.length !== expected.length) return false;
  return timingSafeEqual(computed, expected);
}

export function safeEqualString(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

export function parseRequestedScopes(
  rawScope: string | undefined,
  allowedScopes: readonly string[],
): McpScope[] {
  const allowed = new Set(allowedScopes.filter((s): s is McpScope => (MCP_SCOPES as readonly string[]).includes(s)));
  if (!rawScope?.trim()) {
    return [...allowed];
  }
  const requested = rawScope
    .trim()
    .split(/\s+/)
    .filter((s): s is McpScope => allowed.has(s as McpScope));
  return [...new Set(requested)];
}

// --- Single-use Authorization Code Store -------------------------------------

const localAuthCodes = new Map<string, { payload: OAuthAuthCodePayload; expiresAt: number }>();

function isValkeyReady(valkey: ValkeyClient | null | undefined): valkey is ValkeyClient {
  return valkey?.status === "ready";
}

export async function storeAuthorizationCode(
  valkey: ValkeyClient | null | undefined,
  rawCode: string,
  payload: OAuthAuthCodePayload,
): Promise<void> {
  const key = `oauth:code:${hashToken(rawCode)}`;
  if (isValkeyReady(valkey)) {
    try {
      await valkey.set(key, JSON.stringify(payload), "EX", OAUTH_CODE_TTL_SEC);
      return;
    } catch {
      // Fall through to in-memory fallback.
    }
  }
  const now = Date.now();
  for (const [k, v] of localAuthCodes) {
    if (v.expiresAt <= now) localAuthCodes.delete(k);
  }
  localAuthCodes.set(key, { payload, expiresAt: now + OAUTH_CODE_TTL_SEC * 1000 });
}

export async function consumeAuthorizationCode(
  valkey: ValkeyClient | null | undefined,
  rawCode: string,
): Promise<OAuthAuthCodePayload | null> {
  const key = `oauth:code:${hashToken(rawCode)}`;
  if (isValkeyReady(valkey)) {
    try {
      const results = await valkey.multi().get(key).del(key).exec();
      const raw = results?.[0]?.[1];
      if (typeof raw === "string") {
        return JSON.parse(raw) as OAuthAuthCodePayload;
      }
      return null;
    } catch {
      // Fall through to in-memory fallback.
    }
  }
  const entry = localAuthCodes.get(key);
  if (!entry) return null;
  localAuthCodes.delete(key);
  if (entry.expiresAt <= Date.now()) return null;
  return entry.payload;
}

// --- OAuth Client Lookup -----------------------------------------------------

export async function findActiveOauthClient(db: Db, clientId: string) {
  const rows = await db
    .select()
    .from(mcpOauthClients)
    .where(and(eq(mcpOauthClients.clientId, clientId), eq(mcpOauthClients.isActive, true)))
    .limit(1);
  return rows.at(0) ?? null;
}

// --- Token Issuance, Verification, Rotation & Revocation ---------------------

export async function issueTokenPair(params: {
  db: Db;
  valkey?: ValkeyClient | null;
  userId: string;
  clientId: string;
  scopes: McpScope[];
}): Promise<{
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  scope: string;
}> {
  const accessToken = `ripe_at_${generateOpaqueToken(32)}`;
  const refreshToken = `ripe_rt_${generateOpaqueToken(32)}`;
  const accessTokenHash = hashToken(accessToken);
  const refreshTokenHash = hashToken(refreshToken);
  const now = Date.now();
  const accessExpiresAt = new Date(now + ACCESS_TOKEN_TTL_SEC * 1000);
  const refreshExpiresAt = new Date(now + REFRESH_TOKEN_TTL_SEC * 1000);

  const [row] = await params.db
    .insert(mcpOauthTokens)
    .values({
      userId: params.userId,
      clientId: params.clientId,
      accessTokenHash,
      refreshTokenHash,
      scopes: params.scopes,
      accessExpiresAt,
      refreshExpiresAt,
    })
    .returning({ id: mcpOauthTokens.id });

  if (isValkeyReady(params.valkey)) {
    const cached: VerifiedMcpToken = {
      tokenId: row.id,
      userId: params.userId,
      clientId: params.clientId,
      scopes: params.scopes,
      accessExpiresAt: accessExpiresAt.toISOString(),
    };
    await params.valkey
      .set(`mcp:token:${accessTokenHash}`, JSON.stringify(cached), "EX", TOKEN_CACHE_TTL_SEC)
      .catch(() => undefined);
  }

  return {
    accessToken,
    refreshToken,
    expiresIn: ACCESS_TOKEN_TTL_SEC,
    scope: params.scopes.join(" "),
  };
}

export async function verifyMcpAccessToken(params: {
  db: Db;
  valkey?: ValkeyClient | null;
  rawToken: string;
}): Promise<VerifiedMcpToken | null> {
  if (!params.rawToken) return null;
  const accessTokenHash = hashToken(params.rawToken);
  const cacheKey = `mcp:token:${accessTokenHash}`;

  if (isValkeyReady(params.valkey)) {
    try {
      const cached = await params.valkey.get(cacheKey);
      if (cached) {
        const parsed = JSON.parse(cached) as VerifiedMcpToken;
        if (new Date(parsed.accessExpiresAt).getTime() > Date.now()) {
          return parsed;
        }
      }
    } catch {
      // Fall through to Postgres.
    }
  }

  const now = new Date();
  const rows = await params.db
    .select()
    .from(mcpOauthTokens)
    .where(
      and(
        eq(mcpOauthTokens.accessTokenHash, accessTokenHash),
        isNull(mcpOauthTokens.revokedAt),
        gt(mcpOauthTokens.accessExpiresAt, now),
      ),
    )
    .limit(1);
  const row = rows.at(0);
  if (!row) return null;

  const verified: VerifiedMcpToken = {
    tokenId: row.id,
    userId: row.userId,
    clientId: row.clientId,
    scopes: row.scopes.filter((s): s is McpScope => (MCP_SCOPES as readonly string[]).includes(s)),
    accessExpiresAt: row.accessExpiresAt.toISOString(),
  };

  if (params.valkey) {
    await params.valkey
      .set(cacheKey, JSON.stringify(verified), "EX", TOKEN_CACHE_TTL_SEC)
      .catch(() => undefined);
  }
  return verified;
}

export async function rotateRefreshToken(params: {
  db: Db;
  valkey?: ValkeyClient | null;
  rawRefreshToken: string;
  clientId?: string;
}): Promise<{
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  scope: string;
} | null> {
  const refreshHash = hashToken(params.rawRefreshToken);
  const now = new Date();
  const existingRows = await params.db
    .update(mcpOauthTokens)
    .set({ revokedAt: now })
    .where(
      and(
        eq(mcpOauthTokens.refreshTokenHash, refreshHash),
        isNull(mcpOauthTokens.revokedAt),
        gt(mcpOauthTokens.refreshExpiresAt, now),
        ...(params.clientId ? [eq(mcpOauthTokens.clientId, params.clientId)] : []),
      ),
    )
    .returning();
  const existing = existingRows.at(0);
  if (!existing) return null;

  if (params.valkey) {
    await params.valkey.del(`mcp:token:${existing.accessTokenHash}`).catch(() => undefined);
  }
  const scopes = existing.scopes.filter((s): s is McpScope => (MCP_SCOPES as readonly string[]).includes(s));
  return issueTokenPair({
    db: params.db,
    valkey: params.valkey,
    userId: existing.userId,
    clientId: existing.clientId,
    scopes,
  });
}

export async function revokeToken(params: {
  db: Db;
  valkey?: ValkeyClient | null;
  rawToken: string;
}): Promise<boolean> {
  const tokenHash = hashToken(params.rawToken);
  const now = new Date();
  const rows = await params.db
    .update(mcpOauthTokens)
    .set({ revokedAt: now })
    .where(
      and(
        or(
          eq(mcpOauthTokens.accessTokenHash, tokenHash),
          eq(mcpOauthTokens.refreshTokenHash, tokenHash),
        ),
        isNull(mcpOauthTokens.revokedAt),
      ),
    )
    .returning({ accessTokenHash: mcpOauthTokens.accessTokenHash });
  const valkey = params.valkey;
  if (valkey) {
    await Promise.all(
      rows.map((r) => valkey.del(`mcp:token:${r.accessTokenHash}`).catch(() => undefined)),
    );
  }
  return rows.length > 0;
}

export async function revokeAllUserMcpTokens(
  db: Db,
  valkey: ValkeyClient | null | undefined,
  userId: string,
): Promise<number> {
  const now = new Date();
  const rows = await db
    .update(mcpOauthTokens)
    .set({ revokedAt: now })
    .where(and(eq(mcpOauthTokens.userId, userId), isNull(mcpOauthTokens.revokedAt)))
    .returning({ accessTokenHash: mcpOauthTokens.accessTokenHash });
  if (valkey && rows.length > 0) {
    await Promise.all(
      rows.map((r) => valkey.del(`mcp:token:${r.accessTokenHash}`).catch(() => undefined)),
    );
  }
  return rows.length;
}

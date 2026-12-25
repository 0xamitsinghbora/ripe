import { randomBytes, timingSafeEqual } from "node:crypto";
import { and, asc, eq, inArray, ne } from "drizzle-orm";
import type { Context, Hono } from "hono";
import { z } from "zod";
import type {
  AuthProvidersResponse,
  DeleteAccountResponse,
  McpInboxAckResponse,
  McpInboxItem,
  McpInboxResponse,
  MeResponse,
  OAuthExchangeResponse,
  PresignPhotoResponse,
  RevokeOtherSessionsResponse,
  SyncStateResponse,
} from "../../../shared/api";
import type { McpSourceHost } from "../../../shared/mcp";
import { isLocalDevOrigin } from "../net/devOrigin";
import { revokeAllUserMcpTokens } from "../mcp/oauth";
import { registerBillingRoutes } from "./billingRoutes";
import { dailyInputsSyncSchema, healthMarkersSyncSchema } from "./requestSchemas";
import {
  getSessionUser,
  getSessionWithToken,
  type AuthSessionUser,
  type RipeAuth,
} from "../auth/auth";
import type { Db } from "../db/client";
import {
  account as accountTable,
  mcpInboxItems,
  session as sessionTable,
  subscriptions as subscriptionsTable,
  user as userTable,
  userSyncState,
} from "../db/schema";
import { ApiError, readJson } from "../http";
import {
  cancelStripeSubscription,
  type BillingProviderConfig,
} from "../services/billing";
import {
  getQuotaSnapshot,
  getUserEntitlement,
  invalidateEntitlement,
  recordQuotaTombstone,
} from "../services/entitlements";
import { MAX_PHOTO_BYTES, type PhotoStore } from "../services/photos";
import type { ProgressPhotoStore } from "../services/progressPhotos";
import type { ServerAnalytics } from "../services/analytics";
import type { ValkeyClient } from "../services/valkey";

export type AuthRoutesDeps = {
  auth: RipeAuth;
  db: Db;
  valkey?: ValkeyClient | null;
  photos: PhotoStore;
  progressPhotos?: ProgressPhotoStore;
  authRequired?: boolean;
  authSecret?: string;
  authProviders?: {
    appleOAuth?: boolean;
    googleOAuth?: boolean;
    appleNativeBundleId?: string;
  };
  allowedOAuthOrigins?: string[];
  webhookSecrets?: {
    revenuecat?: string;
    stripe?: string;
    razorpay?: string;
  };
  billing?: BillingProviderConfig;
  billingFetch?: typeof fetch;
  analytics?: ServerAnalytics;
};

const SyncStateSchema = z.object({
  profile: z.unknown().optional(),
  mealLogs: z.unknown().optional(),
  workoutLogs: z.unknown().optional(),
  bodyweightLogs: z.unknown().optional(),
  mealPlan: z.unknown().optional(),
  workoutPlan: z.unknown().optional(),
  settings: z.unknown().optional(),
  dailyInputs: dailyInputsSyncSchema.optional(),
  healthMarkers: healthMarkersSyncSchema.optional(),
});

const PresignSchema = z.object({
  contentType: z.enum(["image/jpeg", "image/png", "image/webp", "image/gif"]),
  bytes: z.number().int().positive().max(MAX_PHOTO_BYTES),
});

const OAuthExchangeSchema = z.object({
  code: z.string().trim().min(16).max(128),
});

const OAuthLinkTicketSchema = z.object({
  provider: z.enum(["google", "apple"]),
});

const OAUTH_HANDOFF_TTL_SEC = 120;
const OAUTH_LINK_TTL_SEC = 120;

type OAuthLinkTicketPayload = { token: string; userId: string; provider: "google" | "apple" };
type OAuthLinkPendingPayload = { userId: string; provider: "google" | "apple" };

/**
 * Shared single-use ephemeral token store backed by Valkey (atomic `MULTI GET+DEL`)
 * with an in-memory TTL map fallback for local dev/tests.
 */
function createEphemeralTokenStore<T>(prefix: string, ttlSec: number) {
  const local = new Map<string, { payload: T; expiresAt: number }>();

  async function store(valkey: ValkeyClient | null | undefined, id: string, payload: T): Promise<void> {
    if (valkey) {
      try {
        await valkey.set(`${prefix}:${id}`, JSON.stringify(payload), "EX", ttlSec);
        return;
      } catch {
        // Fall back to in-memory store.
      }
    }
    const now = Date.now();
    for (const [k, v] of local) {
      if (v.expiresAt <= now) local.delete(k);
    }
    local.set(id, { payload, expiresAt: now + ttlSec * 1000 });
  }

  async function consume(valkey: ValkeyClient | null | undefined, id: string): Promise<T | null> {
    if (valkey) {
      try {
        const key = `${prefix}:${id}`;
        const results = await valkey.multi().get(key).del(key).exec();
        const raw = results?.[0]?.[1];
        if (typeof raw === "string" && raw) {
          return JSON.parse(raw) as T;
        }
        return null;
      } catch {
        // Fall through to in-memory check on Valkey error.
      }
    }
    const entry = local.get(id);
    if (!entry) return null;
    local.delete(id);
    if (entry.expiresAt <= Date.now()) return null;
    return entry.payload;
  }

  return { store, consume };
}

const oauthHandoffStore = createEphemeralTokenStore<OAuthExchangeResponse>(
  "oauth:handoff",
  OAUTH_HANDOFF_TTL_SEC,
);
const oauthLinkTicketStore = createEphemeralTokenStore<OAuthLinkTicketPayload>(
  "oauth:link",
  OAUTH_LINK_TTL_SEC,
);
const oauthLinkPendingStore = createEphemeralTokenStore<OAuthLinkPendingPayload>(
  "oauth:link_pending",
  OAUTH_LINK_TTL_SEC,
);

function resolveOAuthRedirectUri(
  candidate: string | undefined,
  allowedOrigins: readonly string[] = [],
): string {
  const fallback = "ripe://auth/callback";
  if (!candidate) return fallback;
  const trimmed = candidate.trim();
  if (
    trimmed.startsWith("ripe://") ||
    trimmed.startsWith("exp://") ||
    isLocalDevOrigin(trimmed)
  ) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (
      (parsed.protocol === "https:" || parsed.protocol === "http:") &&
      allowedOrigins.includes(parsed.origin)
    ) {
      return trimmed;
    }
  } catch {
    // Invalid URL falls back to app scheme.
  }
  return fallback;
}

function appendQueryParam(baseUrl: string, key: string, value: string): string {
  const sep = baseUrl.includes("?") ? "&" : "?";
  return `${baseUrl}${sep}${encodeURIComponent(key)}=${encodeURIComponent(value)}`;
}

export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) return false;
  return timingSafeEqual(ab, bb);
}

export async function resolveOptionalUser(
  c: Context,
  auth: RipeAuth,
): Promise<AuthSessionUser | null> {
  return getSessionUser(auth, c.req.raw.headers);
}

export function registerAuthAndSyncRoutes(app: Hono, deps: AuthRoutesDeps) {
  const {
    auth,
    db,
    valkey,
    photos,
    authSecret,
    authProviders,
    allowedOAuthOrigins = [],
    billing,
    billingFetch,
    analytics,
  } = deps;

  // Better Auth HTTP endpoints (/api/auth/email-otp/*, /api/auth/sign-in/social, /api/auth/callback/*, etc.)
  app.on(["GET", "POST"], "/api/auth/*", (c) => auth.handler(c.req.raw));

  app.get("/v1/auth/providers", (c) => {
    return c.json<AuthProvidersResponse>({
      emailOtp: true,
      apple: Boolean(authProviders?.appleOAuth),
      google: Boolean(authProviders?.googleOAuth),
      ...(authProviders?.appleNativeBundleId
        ? { appleNativeBundleId: authProviders.appleNativeBundleId }
        : {}),
    });
  });

  app.post("/v1/auth/oauth/link-ticket", async (c) => {
    const session = await getSessionWithToken(auth, c.req.raw.headers);
    if (!session) throw new ApiError("unauthorized", "Sign in required");
    const { provider } = await readJson(c, OAuthLinkTicketSchema);
    const configured =
      provider === "google" ? Boolean(authProviders?.googleOAuth) : Boolean(authProviders?.appleOAuth);
    if (!configured) {
      throw new ApiError("bad_request", `${provider} sign-in is not configured`);
    }
    const ticket = randomBytes(24).toString("hex");
    await oauthLinkTicketStore.store(valkey, ticket, {
      token: session.token,
      userId: session.user.id,
      provider,
    });
    return c.json({ ticket });
  });

  app.get("/v1/auth/oauth/start", async (c) => {
    const provider = c.req.query("provider");
    const linkTicket = c.req.query("link_ticket")?.trim();
    const redirectUri = resolveOAuthRedirectUri(c.req.query("redirect_uri"), allowedOAuthOrigins);
    if (provider !== "google" && provider !== "apple") {
      return c.redirect(appendQueryParam(redirectUri, "error", "Unsupported sign-in provider"), 302);
    }
    const configured =
      provider === "google" ? Boolean(authProviders?.googleOAuth) : Boolean(authProviders?.appleOAuth);
    if (!configured) {
      return c.redirect(appendQueryParam(redirectUri, "error", `${provider} sign-in is not configured`), 302);
    }

    let callbackURL = `/v1/auth/oauth/complete?redirect_uri=${encodeURIComponent(redirectUri)}`;
    let socialRes: Response;
    try {
      if (linkTicket) {
        const link = await oauthLinkTicketStore.consume(valkey, linkTicket);
        if (link?.provider !== provider) {
          return c.redirect(appendQueryParam(redirectUri, "error", "Invalid or expired account link ticket"), 302);
        }
        const pendingId = randomBytes(24).toString("hex");
        await oauthLinkPendingStore.store(valkey, pendingId, {
          userId: link.userId,
          provider: link.provider,
        });
        callbackURL = `/v1/auth/oauth/complete?mode=link&pending=${encodeURIComponent(pendingId)}&redirect_uri=${encodeURIComponent(redirectUri)}`;
        const linkHeaders = new Headers(c.req.raw.headers);
        linkHeaders.set("Authorization", `Bearer ${link.token}`);
        socialRes = await auth.api.linkSocialAccount({
          body: { provider, callbackURL },
          headers: linkHeaders,
          asResponse: true,
        });
      } else {
        socialRes = await auth.api.signInSocial({
          body: { provider, callbackURL },
          headers: c.req.raw.headers,
          asResponse: true,
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not start OAuth flow";
      return c.redirect(appendQueryParam(redirectUri, "error", msg), 302);
    }

    for (const cookie of socialRes.headers.getSetCookie()) {
      c.header("Set-Cookie", cookie, { append: true });
    }

    let targetUrl = socialRes.headers.get("location");
    if (!targetUrl) {
      const data = (await socialRes.json().catch(() => null)) as { url?: string } | null;
      targetUrl = data?.url ?? null;
    }
    if (!targetUrl) {
      return c.redirect(appendQueryParam(redirectUri, "error", "Could not start OAuth flow"), 302);
    }
    return c.redirect(targetUrl, 302);
  });

  app.get("/v1/auth/oauth/complete", async (c) => {
    const redirectUri = resolveOAuthRedirectUri(c.req.query("redirect_uri"), allowedOAuthOrigins);
    const oauthError = c.req.query("error_description") ?? c.req.query("error");
    if (oauthError) {
      return c.redirect(appendQueryParam(redirectUri, "error", oauthError), 302);
    }

    if (c.req.query("mode") === "link") {
      const pendingId = c.req.query("pending")?.trim();
      const pending = pendingId ? await oauthLinkPendingStore.consume(valkey, pendingId) : null;
      if (!pending) {
        return c.redirect(appendQueryParam(redirectUri, "error", "Could not confirm account link"), 302);
      }
      const linkedRows = await db
        .select({ id: accountTable.id })
        .from(accountTable)
        .where(
          and(
            eq(accountTable.userId, pending.userId),
            eq(accountTable.providerId, pending.provider),
          ),
        )
        .limit(1);
      if (linkedRows.length === 0) {
        return c.redirect(appendQueryParam(redirectUri, "error", "Account link was not completed"), 302);
      }
      return c.redirect(appendQueryParam(redirectUri, "linked", "1"), 302);
    }

    const session = await getSessionWithToken(auth, c.req.raw.headers);
    if (!session) {
      return c.redirect(appendQueryParam(redirectUri, "error", "Sign-in session was not established"), 302);
    }

    const code = randomBytes(24).toString("hex");
    await oauthHandoffStore.store(valkey, code, {
      token: session.token,
      user: {
        id: session.user.id,
        email: session.user.email,
        name: session.user.name,
        region: session.user.region,
      },
    });
    return c.redirect(appendQueryParam(redirectUri, "code", code), 302);
  });

  app.post("/v1/auth/oauth/exchange", async (c) => {
    const { code } = await readJson(c, OAuthExchangeSchema);
    const payload = await oauthHandoffStore.consume(valkey, code);
    if (!payload) {
      throw new ApiError("unauthorized", "Invalid or expired sign-in code");
    }
    return c.json<OAuthExchangeResponse>(payload);
  });

  app.post("/v1/auth/sessions/revoke-others", async (c) => {
    const session = await getSessionWithToken(auth, c.req.raw.headers);
    if (!session) throw new ApiError("unauthorized", "Sign in required");
    const revoked = await db
      .delete(sessionTable)
      .where(and(eq(sessionTable.userId, session.user.id), ne(sessionTable.token, session.token)))
      .returning({ id: sessionTable.id });
    await revokeAllUserMcpTokens(db, valkey, session.user.id);
    return c.json<RevokeOtherSessionsResponse>({ revokedCount: revoked.length });
  });

  app.get("/v1/me", async (c) => {
    const user = await resolveOptionalUser(c, auth);
    if (!user) throw new ApiError("unauthorized", "Sign in required");
    const [entitlement, accountRows] = await Promise.all([
      getUserEntitlement(db, valkey, user.id),
      db
        .select({ providerId: accountTable.providerId })
        .from(accountTable)
        .where(eq(accountTable.userId, user.id)),
    ]);
    const quota = await getQuotaSnapshot({ db, valkey, user, entitlement });
    const providerIds = accountRows.map((r) => r.providerId);
    const linkedProviders =
      providerIds.length > 0 ? [...new Set(providerIds)] : ["email"];
    return c.json<MeResponse>({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        region: user.region,
        createdAt: user.createdAt.toISOString(),
      },
      linkedProviders,
      entitlement,
      quota,
    });
  });

  app.delete("/v1/me", async (c) => {
    const user = await resolveOptionalUser(c, auth);
    if (!user) throw new ApiError("unauthorized", "Sign in required");
    if (billing?.stripeSecretKey) {
      const activeStripeSubs = await db
        .select({ externalId: subscriptionsTable.externalId })
        .from(subscriptionsTable)
        .where(
          and(
            eq(subscriptionsTable.userId, user.id),
            eq(subscriptionsTable.source, "stripe"),
            inArray(subscriptionsTable.status, ["active", "trialing", "grace"]),
          ),
        );
      await Promise.all(
        activeStripeSubs.map((sub) =>
          cancelStripeSubscription({
            externalId: sub.externalId,
            stripeSecretKey: billing.stripeSecretKey,
            fetchImpl: billingFetch,
          }),
        ),
      );
    }
    if (authSecret) {
      await recordQuotaTombstone({ db, valkey, secret: authSecret, user });
    }
    await photos.deleteUserPhotos(user.id);
    await deps.progressPhotos?.deleteUserPhotos(user.id);
    await revokeAllUserMcpTokens(db, valkey, user.id);
    await db.delete(userTable).where(eq(userTable.id, user.id));
    await invalidateEntitlement(valkey, user.id);
    analytics?.capture(user.id, "account_deleted", { source: "server" });
    return c.json<DeleteAccountResponse>({ deleted: true });
  });

  app.get("/v1/sync/state", async (c) => {
    const user = await resolveOptionalUser(c, auth);
    if (!user) throw new ApiError("unauthorized", "Sign in required");
    const rows = await db
      .select()
      .from(userSyncState)
      .where(eq(userSyncState.userId, user.id))
      .limit(1);
    const row = rows.at(0);
    if (!row) {
      return c.json<SyncStateResponse>({ updatedAt: null });
    }
    return c.json<SyncStateResponse>({
      profile: row.profile ?? undefined,
      mealLogs: row.mealLogs ?? undefined,
      workoutLogs: row.workoutLogs ?? undefined,
      bodyweightLogs: row.bodyweightLogs ?? undefined,
      mealPlan: row.mealPlan ?? undefined,
      workoutPlan: row.workoutPlan ?? undefined,
      settings: row.settings ?? undefined,
      dailyInputs: row.dailyInputs ?? undefined,
      healthMarkers: row.healthMarkers ?? undefined,
      updatedAt: row.updatedAt.toISOString(),
    });
  });

  app.put("/v1/sync/state", async (c) => {
    const user = await resolveOptionalUser(c, auth);
    if (!user) throw new ApiError("unauthorized", "Sign in required");
    const body = await readJson(c, SyncStateSchema);
    const now = new Date();
    const savedRows = await db
      .insert(userSyncState)
      .values({
        userId: user.id,
        profile: body.profile ?? null,
        mealLogs: body.mealLogs ?? null,
        workoutLogs: body.workoutLogs ?? null,
        bodyweightLogs: body.bodyweightLogs ?? null,
        mealPlan: body.mealPlan ?? null,
        workoutPlan: body.workoutPlan ?? null,
        settings: body.settings ?? null,
        dailyInputs: body.dailyInputs ?? null,
        healthMarkers: body.healthMarkers ?? null,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: userSyncState.userId,
        set: {
          ...(body.profile !== undefined ? { profile: body.profile } : {}),
          ...(body.mealLogs !== undefined ? { mealLogs: body.mealLogs } : {}),
          ...(body.workoutLogs !== undefined ? { workoutLogs: body.workoutLogs } : {}),
          ...(body.bodyweightLogs !== undefined ? { bodyweightLogs: body.bodyweightLogs } : {}),
          ...(body.mealPlan !== undefined ? { mealPlan: body.mealPlan } : {}),
          ...(body.workoutPlan !== undefined ? { workoutPlan: body.workoutPlan } : {}),
          ...(body.settings !== undefined ? { settings: body.settings } : {}),
          ...(body.dailyInputs !== undefined ? { dailyInputs: body.dailyInputs } : {}),
          ...(body.healthMarkers !== undefined ? { healthMarkers: body.healthMarkers } : {}),
          updatedAt: now,
        },
      })
      .returning();
    const saved = savedRows.at(0);
    // Return only the timestamp — echoing the full multi-MB JSONB row wastes bandwidth & GC.
    return c.json<SyncStateResponse>({
      updatedAt: (saved?.updatedAt ?? now).toISOString(),
    });
  });

  const InboxAckSchema = z.object({
    ids: z.array(z.uuid()).max(200),
  });

  app.get("/v1/sync/inbox", async (c) => {
    const user = await resolveOptionalUser(c, auth);
    if (!user) throw new ApiError("unauthorized", "Sign in required");
    const rows = await db
      .select()
      .from(mcpInboxItems)
      .where(and(eq(mcpInboxItems.userId, user.id), eq(mcpInboxItems.status, "pending")))
      .orderBy(asc(mcpInboxItems.createdAt))
      .limit(200);
    const items: McpInboxItem[] = rows.flatMap((row): McpInboxItem[] => {
      if (row.kind !== "meal_log" && row.kind !== "workout_log") return [];
      return [
        {
          id: row.id,
          kind: row.kind,
          idempotencyKey: row.idempotencyKey,
          sourceHost: (row.sourceHost as McpSourceHost | null) ?? null,
          status: row.status === "applied" ? "applied" : "pending",
          payload: row.payload as McpInboxItem["payload"],
          createdAt: row.createdAt.toISOString(),
        } as McpInboxItem,
      ];
    });
    return c.json<McpInboxResponse>({ items });
  });

  app.post("/v1/sync/inbox/ack", async (c) => {
    const user = await resolveOptionalUser(c, auth);
    if (!user) throw new ApiError("unauthorized", "Sign in required");
    const { ids } = await readJson(c, InboxAckSchema);
    if (ids.length === 0) return c.json<McpInboxAckResponse>({ acknowledged: 0 });
    const updated = await db
      .update(mcpInboxItems)
      .set({ status: "applied", appliedAt: new Date() })
      .where(
        and(
          eq(mcpInboxItems.userId, user.id),
          eq(mcpInboxItems.status, "pending"),
          inArray(mcpInboxItems.id, ids),
        ),
      )
      .returning({ id: mcpInboxItems.id });
    return c.json<McpInboxAckResponse>({ acknowledged: updated.length });
  });

  app.post("/v1/photos/presign", async (c) => {
    const user = await resolveOptionalUser(c, auth);
    if (deps.authRequired && !user) throw new ApiError("unauthorized", "Sign in required");
    const { contentType, bytes } = await readJson(c, PresignSchema);
    const result = await photos.createPresignedUpload(contentType, bytes, user?.id);
    return c.json<PresignPhotoResponse>(result);
  });

  registerBillingRoutes(app, deps);
}

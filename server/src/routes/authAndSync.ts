import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { and, eq, inArray, ne } from "drizzle-orm";
import type { Context, Hono } from "hono";
import { z } from "zod";
import type {
  AuthProvidersResponse,
  BillingConfigResponse,
  CreateCheckoutResponse,
  DeleteAccountResponse,
  MeResponse,
  OAuthExchangeResponse,
  PresignPhotoResponse,
  RevokeOtherSessionsResponse,
  SyncEntitlementResponse,
  SyncStateResponse,
  UpdateRegionResponse,
} from "../../../shared/api";
import { ALL_SKU_IDS, type SkuId } from "../../../shared/pricing/catalog";
import {
  getSessionUser,
  getSessionWithToken,
  type AuthSessionUser,
  type RipeAuth,
} from "../auth/auth";
import type { Db } from "../db/client";
import {
  account as accountTable,
  session as sessionTable,
  subscriptions as subscriptionsTable,
  user as userTable,
  userSyncState,
} from "../db/schema";
import { ApiError, readJson } from "../http";
import {
  buildOfferingForCountry,
  cancelStripeSubscription,
  createCheckoutSession,
  resolveFallbackExpiry,
  syncRevenueCatEntitlement,
  type BillingProviderConfig,
} from "../services/billing";
import {
  getQuotaSnapshot,
  getUserEntitlement,
  invalidateEntitlement,
  recordQuotaTombstone,
  upsertSubscription,
} from "../services/entitlements";
import { MAX_PHOTO_BYTES, type PhotoStore } from "../services/photos";
import type { ServerAnalytics } from "../services/analytics";
import type { ValkeyClient } from "../services/valkey";

export type AuthRoutesDeps = {
  auth: RipeAuth;
  db: Db;
  valkey?: ValkeyClient | null;
  photos: PhotoStore;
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
  schemaVersion: z.number().int().positive().max(1000).optional(),
});

const PresignSchema = z.object({
  contentType: z.enum(["image/jpeg", "image/png", "image/webp", "image/gif"]),
  bytes: z.number().int().positive().max(MAX_PHOTO_BYTES),
});

const SkuEnum = z.enum(ALL_SKU_IDS as [SkuId, ...SkuId[]]);

const CheckoutSchema = z.object({
  skuId: SkuEnum,
  countryCode: z.string().trim().min(2).max(3).optional(),
  provider: z.enum(["stripe", "razorpay"]).optional(),
  successUrl: z.string().max(300).optional(),
  cancelUrl: z.string().max(300).optional(),
});

const SyncEntitlementSchema = z.object({
  source: z.enum(["revenuecat", "stripe", "razorpay"]).optional(),
  productId: z.string().trim().min(1).max(120).optional(),
  rcAppUserId: z.string().trim().min(1).max(120).optional(),
});

const UpdateRegionSchema = z.object({
  region: z.string().trim().regex(/^[A-Za-z]{2}$/, "Region must be a 2-letter ISO country code"),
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
    trimmed.startsWith("http://localhost:") ||
    trimmed.startsWith("http://localhost/") ||
    trimmed.startsWith("http://127.0.0.1:") ||
    trimmed.startsWith("http://127.0.0.1/")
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

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) return false;
  return timingSafeEqual(ab, bb);
}

function verifyStripeSignature(
  rawBody: string,
  header: string | undefined,
  secret: string,
  nowSec = Math.floor(Date.now() / 1000),
): boolean {
  if (!header) return false;
  let timestamp: string | undefined;
  const signatures: string[] = [];
  for (const kv of header.split(",")) {
    const idx = kv.indexOf("=");
    if (idx <= 0) continue;
    const key = kv.slice(0, idx).trim();
    const val = kv.slice(idx + 1).trim();
    if (key === "t" && !timestamp) timestamp = val;
    if (key === "v1" && val) signatures.push(val);
  }
  if (!timestamp || signatures.length === 0) return false;
  const parsedTs = Number.parseInt(timestamp, 10);
  if (!Number.isFinite(parsedTs) || Math.abs(nowSec - parsedTs) > 300) return false;
  const expected = createHmac("sha256", secret).update(`${timestamp}.${rawBody}`).digest("hex");
  return signatures.some((sig) => safeEqual(expected, sig));
}

function verifyHmacHex(rawBody: string, signature: string | undefined, secret: string): boolean {
  if (!signature) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  return safeEqual(expected, signature);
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
    webhookSecrets,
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
      return c.json<SyncStateResponse>({ schemaVersion: 1, updatedAt: null });
    }
    return c.json<SyncStateResponse>({
      profile: row.profile ?? undefined,
      mealLogs: row.mealLogs ?? undefined,
      workoutLogs: row.workoutLogs ?? undefined,
      bodyweightLogs: row.bodyweightLogs ?? undefined,
      mealPlan: row.mealPlan ?? undefined,
      workoutPlan: row.workoutPlan ?? undefined,
      settings: row.settings ?? undefined,
      schemaVersion: row.schemaVersion,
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
        schemaVersion: body.schemaVersion ?? 1,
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
          ...(body.schemaVersion !== undefined ? { schemaVersion: body.schemaVersion } : {}),
          updatedAt: now,
        },
      })
      .returning();
    const saved = savedRows.at(0);
    if (!saved) {
      return c.json<SyncStateResponse>({
        schemaVersion: body.schemaVersion ?? 1,
        updatedAt: now.toISOString(),
      });
    }

    return c.json<SyncStateResponse>({
      profile: saved.profile ?? undefined,
      mealLogs: saved.mealLogs ?? undefined,
      workoutLogs: saved.workoutLogs ?? undefined,
      bodyweightLogs: saved.bodyweightLogs ?? undefined,
      mealPlan: saved.mealPlan ?? undefined,
      workoutPlan: saved.workoutPlan ?? undefined,
      settings: saved.settings ?? undefined,
      schemaVersion: saved.schemaVersion,
      updatedAt: saved.updatedAt.toISOString(),
    });
  });

  app.post("/v1/photos/presign", async (c) => {
    const user = await resolveOptionalUser(c, auth);
    if (deps.authRequired && !user) throw new ApiError("unauthorized", "Sign in required");
    const { contentType, bytes } = await readJson(c, PresignSchema);
    const result = await photos.createPresignedUpload(contentType, bytes, user?.id);
    return c.json<PresignPhotoResponse>(result);
  });

  // --- Pricing, Checkout & Entitlement Sync ---------------------------------

  app.get("/v1/billing/config", async (c) => {
    const user = await resolveOptionalUser(c, auth);
    const requestedCountry = c.req.query("country")?.trim();
    const cfCountry = c.req.header("cf-ipcountry")?.trim();
    const country = requestedCountry || user?.region || (cfCountry && cfCountry !== "XX" ? cfCountry : "US");
    const offering = buildOfferingForCountry(country);
    const entitlement = user ? await getUserEntitlement(db, valkey, user.id) : null;
    const quota = user ? await getQuotaSnapshot({ db, valkey, user, entitlement: entitlement ?? undefined }) : null;
    return c.json<BillingConfigResponse>({
      offering,
      providers: {
        revenuecat: Boolean(webhookSecrets?.revenuecat || billing?.revenuecatApiKey),
        stripe: Boolean(billing?.stripeSecretKey),
        razorpay: Boolean(billing?.razorpayKeyId && billing.razorpayKeySecret),
      },
      entitlement,
      quota,
    });
  });

  app.post("/v1/billing/checkout", async (c) => {
    const user = await resolveOptionalUser(c, auth);
    if (!user) throw new ApiError("unauthorized", "Sign in required to start checkout");
    const body = await readJson(c, CheckoutSchema);
    const result = await createCheckoutSession(
      {
        user,
        skuId: body.skuId,
        countryCode: body.countryCode,
        provider: body.provider,
        successUrl: body.successUrl,
        cancelUrl: body.cancelUrl,
      },
      { config: billing, fetchImpl: billingFetch },
    );
    analytics?.capture(user.id, "checkout_session_created", {
      provider: result.provider,
      sku_id: body.skuId,
      country_code: (body.countryCode ?? user.region).toUpperCase(),
    });
    return c.json<CreateCheckoutResponse>(result);
  });

  app.post("/v1/billing/sync", async (c) => {
    const user = await resolveOptionalUser(c, auth);
    if (!user) throw new ApiError("unauthorized", "Sign in required");
    const body = await readJson(c, SyncEntitlementSchema);
    const syncedFrom = await syncRevenueCatEntitlement({
      db,
      valkey,
      userId: user.id,
      rcAppUserId: body.rcAppUserId,
      revenuecatApiKey: billing?.revenuecatApiKey,
      fetchImpl: billingFetch,
    });
    const entitlement = await getUserEntitlement(db, valkey, user.id);
    const quota = await getQuotaSnapshot({ db, valkey, user, entitlement });
    analytics?.identify(user.id, {
      is_paid: entitlement.isPaid,
      subscription_status: entitlement.status,
      ...(entitlement.plan ? { plan: entitlement.plan } : {}),
      ...(entitlement.source ? { billing_source: entitlement.source } : {}),
    });
    return c.json<SyncEntitlementResponse>({ entitlement, quota, syncedFrom });
  });

  app.post("/v1/me/region", async (c) => {
    const user = await resolveOptionalUser(c, auth);
    if (!user) throw new ApiError("unauthorized", "Sign in required");
    const { region } = await readJson(c, UpdateRegionSchema);
    const normalized = region.toUpperCase();
    await db
      .update(userTable)
      .set({ region: normalized, updatedAt: new Date() })
      .where(eq(userTable.id, user.id));
    const updatedUser: AuthSessionUser = { ...user, region: normalized };
    const entitlement = await getUserEntitlement(db, valkey, user.id);
    const quota = await getQuotaSnapshot({ db, valkey, user: updatedUser, entitlement });
    analytics?.identify(user.id, { country: normalized });
    return c.json<UpdateRegionResponse>({ region: normalized, quota });
  });

  // --- Signed Billing Webhooks ----------------------------------------------

  app.post("/v1/webhooks/revenuecat", async (c) => {
    const secret = webhookSecrets?.revenuecat;
    if (!secret) throw new ApiError("forbidden", "RevenueCat webhook secret not configured");
    const authHeader = c.req.header("authorization") ?? "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : authHeader.trim();
    if (!token || !safeEqual(token, secret)) {
      throw new ApiError("unauthorized", "Invalid RevenueCat webhook authorization");
    }
    const payload = (await c.req.json().catch(() => null)) as {
      event?: {
        id?: string;
        type?: string;
        app_user_id?: string;
        product_id?: string;
        expiration_at_ms?: number | null;
        period_type?: string;
        is_trial_conversion?: boolean;
      };
    } | null;
    const ev = payload?.event;
    if (!ev?.app_user_id || !ev.type) {
      throw new ApiError("bad_request", "Malformed RevenueCat webhook event");
    }
    const statusMap: Record<string, "trialing" | "active" | "grace" | "expired" | "canceled"> = {
      INITIAL_PURCHASE: ev.period_type === "TRIAL" ? "trialing" : "active",
      NON_RENEWING_PURCHASE: "active",
      RENEWAL: "active",
      PRODUCT_CHANGE: "active",
      UNCANCELLATION: "active",
      SUBSCRIPTION_EXTENDED: "active",
      BILLING_ISSUE: "grace",
      SUBSCRIPTION_PAUSED: "canceled",
      CANCELLATION: "canceled",
      EXPIRATION: "expired",
    };
    const status = ev.type in statusMap ? statusMap[ev.type] : undefined;
    if (status) {
      const productId = ev.product_id ?? "healthos_pro_annual_14dtrial_v1";
      const expiresAt = ev.expiration_at_ms
        ? new Date(ev.expiration_at_ms)
        : ev.type === "NON_RENEWING_PURCHASE"
          ? resolveFallbackExpiry(productId)
          : null;
      await upsertSubscription(db, valkey, {
        userId: ev.app_user_id,
        source: "revenuecat",
        externalId: ev.id ?? null,
        productId,
        status,
        expiresAt,
        rawPayload: payload,
      });
      analytics?.identify(ev.app_user_id, {
        is_paid: status === "active" || status === "trialing" || status === "grace",
        subscription_status: status,
        plan: productId,
        billing_source: "revenuecat",
      });
      if (status === "trialing") {
        analytics?.capture(ev.app_user_id, "trial_started", { source: "revenuecat", product_id: productId });
      } else if (ev.type === "RENEWAL") {
        if (ev.is_trial_conversion) {
          analytics?.capture(ev.app_user_id, "trial_converted", { source: "revenuecat", product_id: productId });
        }
        analytics?.capture(ev.app_user_id, "subscription_renewed", { source: "revenuecat", product_id: productId });
      } else if (status === "grace") {
        analytics?.capture(ev.app_user_id, "subscription_billing_issue", { source: "revenuecat", product_id: productId });
      } else if (status === "canceled") {
        analytics?.capture(ev.app_user_id, "subscription_canceled", { source: "revenuecat", product_id: productId });
      } else if (status === "expired") {
        analytics?.capture(ev.app_user_id, "subscription_expired", { source: "revenuecat", product_id: productId });
      } else {
        analytics?.capture(ev.app_user_id, "subscription_activated", {
          source: "revenuecat",
          product_id: productId,
          status,
        });
      }
    }
    return c.json({ ok: true });
  });

  app.post("/v1/webhooks/stripe", async (c) => {
    const secret = webhookSecrets?.stripe;
    if (!secret) throw new ApiError("forbidden", "Stripe webhook secret not configured");
    const rawBody = await c.req.text();
    if (!verifyStripeSignature(rawBody, c.req.header("stripe-signature"), secret)) {
      throw new ApiError("unauthorized", "Invalid Stripe signature");
    }
    const event = JSON.parse(rawBody) as {
      id?: string;
      type?: string;
      data?: {
        object?: {
          id?: string;
          subscription?: string;
          status?: string;
          payment_status?: string;
          mode?: string;
          client_reference_id?: string;
          metadata?: Record<string, string>;
          parent?: { subscription_details?: { metadata?: Record<string, string> } };
          current_period_end?: number;
          lines?: { data?: { period?: { end?: number } }[] };
          items?: { data?: { price?: { id?: string } }[] };
        };
      };
    };
    const obj = event.data?.object;
    const userId =
      obj?.metadata?.userId ??
      obj?.parent?.subscription_details?.metadata?.userId ??
      obj?.client_reference_id;
    if (userId && obj) {
      const productId =
        obj.items?.data?.[0]?.price?.id ??
        obj.metadata?.productId ??
        obj.parent?.subscription_details?.metadata?.productId ??
        "healthos_pro_annual_v1";
      const isCheckout = event.type === "checkout.session.completed";
      const statusRaw =
        obj.status ??
        (event.type === "customer.subscription.deleted"
          ? "canceled"
          : event.type === "invoice.payment_failed"
            ? "past_due"
            : isCheckout && obj.payment_status === "unpaid"
              ? "past_due"
              : "active");
      const status: "trialing" | "active" | "grace" | "expired" | "canceled" =
        statusRaw === "trialing"
          ? "trialing"
          : statusRaw === "past_due"
            ? "grace"
            : statusRaw === "canceled" || statusRaw === "unpaid"
              ? "canceled"
              : "active";
      const periodEnd = obj.current_period_end ?? obj.lines?.data?.[0]?.period?.end;
      const expiresAt = periodEnd
        ? new Date(periodEnd * 1000)
        : isCheckout || event.type === "invoice.paid" || event.type === "invoice.payment_succeeded"
          ? resolveFallbackExpiry(productId)
          : null;
      await upsertSubscription(db, valkey, {
        userId,
        source: "stripe",
        externalId: obj.subscription ?? obj.id ?? event.id ?? null,
        productId,
        status,
        expiresAt,
        rawPayload: event,
      });
      analytics?.identify(userId, {
        is_paid: status === "active" || status === "trialing" || status === "grace",
        subscription_status: status,
        plan: productId,
        billing_source: "stripe",
      });
      if (status === "trialing") {
        analytics?.capture(userId, "trial_started", { source: "stripe", product_id: productId });
      } else if (status === "grace") {
        analytics?.capture(userId, "subscription_billing_issue", { source: "stripe", product_id: productId });
      } else if (status === "canceled") {
        analytics?.capture(userId, "subscription_canceled", { source: "stripe", product_id: productId });
      } else if (event.type === "invoice.paid" || event.type === "invoice.payment_succeeded") {
        analytics?.capture(userId, "subscription_renewed", { source: "stripe", product_id: productId });
      } else {
        analytics?.capture(userId, "subscription_activated", {
          source: "stripe",
          product_id: productId,
          status,
        });
      }
    }
    return c.json({ ok: true });
  });

  app.post("/v1/webhooks/razorpay", async (c) => {
    const secret = webhookSecrets?.razorpay;
    if (!secret) throw new ApiError("forbidden", "Razorpay webhook secret not configured");
    const rawBody = await c.req.text();
    if (!verifyHmacHex(rawBody, c.req.header("x-razorpay-signature"), secret)) {
      throw new ApiError("unauthorized", "Invalid Razorpay signature");
    }
    const event = JSON.parse(rawBody) as {
      event?: string;
      payload?: {
        payment?: { entity?: { id?: string; notes?: Record<string, string | undefined> } };
        payment_link?: { entity?: { id?: string; notes?: Record<string, string | undefined> } };
        subscription?: {
          entity?: { id?: string; plan_id?: string; current_end?: number; notes?: Record<string, string | undefined> };
        };
      };
    };
    const sub = event.payload?.subscription?.entity;
    const paymentLink = event.payload?.payment_link?.entity;
    const payment = event.payload?.payment?.entity;
    const notes = sub?.notes ?? paymentLink?.notes ?? payment?.notes;
    const userId = notes?.userId;
    if (userId) {
      const rzpStatusMap: Record<string, "active" | "grace" | "canceled" | "expired"> = {
        "payment_link.paid": "active",
        "payment.captured": "active",
        "order.paid": "active",
        "subscription.activated": "active",
        "subscription.charged": "active",
        "subscription.authenticated": "active",
        "subscription.pending": "grace",
        "subscription.cancelled": "canceled",
        "subscription.halted": "canceled",
        "subscription.completed": "expired",
        "subscription.expired": "expired",
      };
      const status = event.event && event.event in rzpStatusMap ? rzpStatusMap[event.event] : undefined;
      if (!status) {
        return c.json({ ok: true });
      }
      const productId = sub?.plan_id ?? notes.productId ?? "healthos_india_prepaid_annual_v1";
      const expiresAt = sub?.current_end
        ? new Date(sub.current_end * 1000)
        : resolveFallbackExpiry(productId);
      await upsertSubscription(db, valkey, {
        userId,
        source: "razorpay",
        externalId: sub?.id ?? paymentLink?.id ?? payment?.id ?? null,
        productId,
        status,
        expiresAt,
        rawPayload: event,
      });
      const isPaid = status === "active" || status === "grace";
      analytics?.identify(userId, {
        is_paid: isPaid,
        subscription_status: status,
        plan: productId,
        billing_source: "razorpay",
      });
      analytics?.capture(
        userId,
        status === "canceled"
          ? "subscription_canceled"
          : status === "expired"
            ? "subscription_expired"
            : status === "grace"
              ? "subscription_billing_issue"
              : "subscription_activated",
        status === "active"
          ? { source: "razorpay", product_id: productId, status }
          : { source: "razorpay", product_id: productId },
      );
    }
    return c.json({ ok: true });
  });
}

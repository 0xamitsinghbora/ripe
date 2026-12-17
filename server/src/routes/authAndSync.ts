import { createHmac, timingSafeEqual } from "node:crypto";
import { eq } from "drizzle-orm";
import type { Context, Hono } from "hono";
import { z } from "zod";
import type {
  BillingConfigResponse,
  CreateCheckoutResponse,
  MeResponse,
  PresignPhotoResponse,
  SyncEntitlementResponse,
  SyncStateResponse,
  UpdateRegionResponse,
} from "../../../shared/api";
import { ALL_SKU_IDS, type SkuId } from "../../../shared/pricing/catalog";
import { getSessionUser, type AuthSessionUser, type RipeAuth } from "../auth/auth";
import type { Db } from "../db/client";
import { user as userTable, userSyncState } from "../db/schema";
import { ApiError, readJson } from "../http";
import {
  buildOfferingForCountry,
  createCheckoutSession,
  resolveFallbackExpiry,
  syncRevenueCatEntitlement,
  type BillingProviderConfig,
} from "../services/billing";
import {
  getQuotaSnapshot,
  getUserEntitlement,
  upsertSubscription,
} from "../services/entitlements";
import { MAX_PHOTO_BYTES, type PhotoStore } from "../services/photos";
import type { ValkeyClient } from "../services/valkey";

export type AuthRoutesDeps = {
  auth: RipeAuth;
  db: Db;
  valkey?: ValkeyClient | null;
  photos: PhotoStore;
  authRequired?: boolean;
  webhookSecrets?: {
    revenuecat?: string;
    stripe?: string;
    razorpay?: string;
  };
  billing?: BillingProviderConfig;
  billingFetch?: typeof fetch;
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

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) return false;
  return timingSafeEqual(ab, bb);
}

function verifyStripeSignature(rawBody: string, header: string | undefined, secret: string): boolean {
  if (!header) return false;
  const parts = Object.fromEntries(
    header.split(",").map((kv) => {
      const idx = kv.indexOf("=");
      return idx > 0 ? [kv.slice(0, idx).trim(), kv.slice(idx + 1).trim()] : ["", ""];
    }),
  );
  if (!parts.t || !parts.v1) return false;
  const expected = createHmac("sha256", secret).update(`${parts.t}.${rawBody}`).digest("hex");
  return safeEqual(expected, parts.v1);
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
  const { auth, db, valkey, photos, webhookSecrets, billing, billingFetch } = deps;

  // Better Auth HTTP endpoints (/api/auth/email-otp/*, /api/auth/get-session, /api/auth/sign-out, etc.)
  app.on(["GET", "POST"], "/api/auth/*", (c) => auth.handler(c.req.raw));

  app.get("/v1/me", async (c) => {
    const user = await resolveOptionalUser(c, auth);
    if (!user) throw new ApiError("unauthorized", "Sign in required");
    const entitlement = await getUserEntitlement(db, valkey, user.id);
    const quota = await getQuotaSnapshot({ db, valkey, user, entitlement });
    return c.json<MeResponse>({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        region: user.region,
        createdAt: user.createdAt.toISOString(),
      },
      entitlement,
      quota,
    });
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
          status?: string;
          payment_status?: string;
          mode?: string;
          client_reference_id?: string;
          metadata?: Record<string, string>;
          current_period_end?: number;
          items?: { data?: { price?: { id?: string } }[] };
        };
      };
    };
    const obj = event.data?.object;
    const userId = obj?.metadata?.userId ?? obj?.client_reference_id;
    if (userId && obj) {
      const productId = obj.items?.data?.[0]?.price?.id ?? obj.metadata?.productId ?? "healthos_pro_annual_v1";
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
      const expiresAt = obj.current_period_end
        ? new Date(obj.current_period_end * 1000)
        : isCheckout && obj.mode === "payment"
          ? resolveFallbackExpiry(productId)
          : null;
      await upsertSubscription(db, valkey, {
        userId,
        source: "stripe",
        externalId: obj.id ?? event.id ?? null,
        productId,
        status,
        expiresAt,
        rawPayload: event,
      });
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
      const canceled = event.event === "subscription.cancelled" || event.event === "subscription.halted";
      const productId = sub?.plan_id ?? notes.productId ?? "healthos_india_prepaid_annual_v1";
      const expiresAt = sub?.current_end
        ? new Date(sub.current_end * 1000)
        : resolveFallbackExpiry(productId);
      await upsertSubscription(db, valkey, {
        userId,
        source: "razorpay",
        externalId: sub?.id ?? paymentLink?.id ?? payment?.id ?? null,
        productId,
        status: canceled ? "canceled" : "active",
        expiresAt,
        rawPayload: event,
      });
    }
    return c.json({ ok: true });
  });
}

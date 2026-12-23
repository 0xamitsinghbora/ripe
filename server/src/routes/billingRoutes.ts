/**
 * Pricing config, web checkout, RevenueCat sync, region update, and signed
 * billing webhook routes (RevenueCat, Stripe, Razorpay).
 */
import { createHmac } from "node:crypto";
import { eq } from "drizzle-orm";
import type { Hono } from "hono";
import { z } from "zod";
import type {
  BillingConfigResponse,
  CreateCheckoutResponse,
  SyncEntitlementResponse,
  UpdateRegionResponse,
} from "../../../shared/api";
import { ALL_SKU_IDS, SKU_IDS, getPaywallOffering, type SkuId } from "../../../shared/pricing/catalog";
import type { AuthSessionUser } from "../auth/auth";
import { user as userTable } from "../db/schema";
import { ApiError, readJson } from "../http";
import {
  createCheckoutSession,
  resolveFallbackExpiry,
  syncRevenueCatEntitlement,
} from "../services/billing";
import {
  getQuotaSnapshot,
  getUserEntitlement,
  upsertSubscription,
} from "../services/entitlements";
import { resolveOptionalUser, safeEqual, type AuthRoutesDeps } from "./authAndSync";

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
});

const UpdateRegionSchema = z.object({
  region: z.string().trim().regex(/^[A-Za-z]{2}$/, "Region must be a 2-letter ISO country code"),
});

export function verifyStripeSignature(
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

export function verifyHmacHex(rawBody: string, signature: string | undefined, secret: string): boolean {
  if (!signature) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  return safeEqual(expected, signature);
}


function recordSubscriptionAnalytics(
  analytics: AuthRoutesDeps["analytics"],
  params: {
    userId: string;
    source: "revenuecat" | "stripe" | "razorpay";
    productId: string;
    status: "trialing" | "active" | "grace" | "expired" | "canceled";
    renewed?: boolean;
    trialConverted?: boolean;
  },
): void {
  if (!analytics) return;
  const { userId, source, productId, status, renewed, trialConverted } = params;
  analytics.identify(userId, {
    is_paid: status === "active" || status === "trialing" || status === "grace",
    subscription_status: status,
    plan: productId,
    billing_source: source,
  });
  if (status === "trialing") {
    analytics.capture(userId, "trial_started", { source, product_id: productId });
  } else if (renewed) {
    if (trialConverted) {
      analytics.capture(userId, "trial_converted", { source, product_id: productId });
    }
    analytics.capture(userId, "subscription_renewed", { source, product_id: productId });
  } else if (status === "grace") {
    analytics.capture(userId, "subscription_billing_issue", { source, product_id: productId });
  } else if (status === "canceled") {
    analytics.capture(userId, "subscription_canceled", { source, product_id: productId });
  } else if (status === "expired") {
    analytics.capture(userId, "subscription_expired", { source, product_id: productId });
  } else {
    analytics.capture(userId, "subscription_activated", { source, product_id: productId, status });
  }
}

export function registerBillingRoutes(app: Hono, deps: AuthRoutesDeps) {
  const { auth, db, valkey, webhookSecrets, billing, billingFetch, analytics } = deps;

  // --- Pricing, Checkout & Entitlement Sync ---------------------------------

  app.get("/v1/billing/config", async (c) => {
    const user = await resolveOptionalUser(c, auth);
    const requestedCountry = c.req.query("country")?.trim();
    const cfCountry = c.req.header("cf-ipcountry")?.trim();
    const country = requestedCountry || user?.region || (cfCountry && cfCountry !== "XX" ? cfCountry : "US");
    const offering = getPaywallOffering(country);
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
    await readJson(c, SyncEntitlementSchema);
    const syncedFrom = await syncRevenueCatEntitlement({
      db,
      valkey,
      userId: user.id,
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
      const productId = ev.product_id ?? SKU_IDS.proAnnualTrial14d;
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
      recordSubscriptionAnalytics(analytics, {
        userId: ev.app_user_id,
        source: "revenuecat",
        productId,
        status,
        renewed: ev.type === "RENEWAL",
        trialConverted: ev.is_trial_conversion,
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
        SKU_IDS.proAnnual;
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
      recordSubscriptionAnalytics(analytics, {
        userId,
        source: "stripe",
        productId,
        status,
        renewed: event.type === "invoice.paid" || event.type === "invoice.payment_succeeded",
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
      const productId = sub?.plan_id ?? notes.productId ?? SKU_IDS.indiaPrepaidAnnual;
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
      recordSubscriptionAnalytics(analytics, {
        userId,
        source: "razorpay",
        productId,
        status,
      });
    }
    return c.json({ ok: true });
  });
}

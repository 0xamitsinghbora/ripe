import { DAY_MS } from "../../../shared/math";
import {
  PRO_ENTITLEMENT_ID,
  SKU_IDS,
  findMarketPlanBySku,
  getSkuDurationDays,
  resolvePricingMarket,
  type PricingPlan,
  type SkuId,
} from "../../../shared/pricing/catalog";
import type { AuthSessionUser } from "../auth/auth";
import type { Db } from "../db/client";
import { ApiError } from "../http";
import { upsertSubscription } from "./entitlements";
import type { ValkeyClient } from "./valkey";

const RAZORPAY_PAYMENT_LINKS_URL = "https://api.razorpay.com/v1/payment_links";
const STRIPE_API_BASE = "https://api.stripe.com/v1";
const REVENUECAT_SUBSCRIBERS_URL = "https://api.revenuecat.com/v1/subscribers";

export type BillingProviderConfig = {
  revenuecatWebhookAuth?: string;
  revenuecatApiKey?: string;
  stripeSecretKey?: string;
  stripeWebhookSecret?: string;
  stripePriceMap?: Partial<Record<SkuId, string>>;
  razorpayKeyId?: string;
  razorpayKeySecret?: string;
  razorpayWebhookSecret?: string;
  returnUrl?: string;
};

export type CheckoutDeps = {
  config?: BillingProviderConfig;
  fetchImpl?: typeof fetch;
};

/** Converts decimal major-unit price into Stripe/Razorpay smallest currency unit. */
export function toMinorUnits(amount: number, zeroDecimalCurrency?: boolean): number {
  return zeroDecimalCurrency ? Math.round(amount) : Math.round(amount * 100);
}

/** Validates an app/web redirect URL so checkout cannot become an open redirect. */
export function resolveCheckoutReturnUrl(
  candidate: string | undefined,
  fallbackBase: string,
  suffix: string,
): string {
  const defaultUrl = `${fallbackBase.replace(/\/$/, "")}/${suffix}`;
  if (!candidate) return defaultUrl;
  const trimmed = candidate.trim();
  if (
    trimmed.startsWith("ripe://") ||
    trimmed.startsWith("https://") ||
    trimmed.startsWith("http://localhost")
  ) {
    return trimmed;
  }
  return defaultUrl;
}

/**
 * Strict redirect-URL allowlist for MCP web checkout and `/checkout/return`.
 * Unlike mobile `resolveCheckoutReturnUrl`, this rejects arbitrary `https://`
 * hosts and only accepts exact origins in `allowedOrigins` (plus `http://localhost`
 * outside production when `allowLocalhost` is true).
 */
export function resolveStrictCheckoutReturnUrl(
  candidate: string | undefined,
  allowedOrigins: readonly string[],
  fallbackUrl: string,
  options?: { allowLocalhost?: boolean },
): string {
  if (!candidate) return fallbackUrl;
  const trimmed = candidate.trim();
  if (!trimmed) return fallbackUrl;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return fallbackUrl;
  }

  // Block embedded credentials (`https://chatgpt.com@evil.com`) and non-HTTPS schemes.
  if (parsed.username || parsed.password) return fallbackUrl;

  const isLocalHttp =
    Boolean(options?.allowLocalhost) &&
    parsed.protocol === "http:" &&
    (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1");

  if (parsed.protocol !== "https:" && !isLocalHttp) {
    return fallbackUrl;
  }

  const normalizedAllowed = new Set<string>();
  for (const raw of allowedOrigins) {
    try {
      const originUrl = new URL(raw.trim());
      if (originUrl.protocol === "https:" || (Boolean(options?.allowLocalhost) && originUrl.protocol === "http:")) {
        normalizedAllowed.add(originUrl.origin);
      }
    } catch {
      // Skip malformed allowlist entries.
    }
  }

  if (normalizedAllowed.has(parsed.origin) || isLocalHttp) {
    return parsed.toString();
  }
  return fallbackUrl;
}

export async function createCheckoutSession(
  params: {
    user: AuthSessionUser;
    skuId: SkuId;
    countryCode?: string;
    provider?: "stripe" | "razorpay";
    successUrl?: string;
    cancelUrl?: string;
  },
  deps: CheckoutDeps,
): Promise<{
  provider: "stripe" | "razorpay";
  checkoutUrl: string;
  sessionId: string;
  expiresAt?: string;
}> {
  const config = deps.config ?? {};
  const fetchFn = deps.fetchImpl ?? fetch;
  const country = params.countryCode ?? params.user.region;
  const market = resolvePricingMarket(country);
  const plan = findMarketPlanBySku(country, params.skuId);
  if (!plan) {
    throw new ApiError("bad_request", `SKU ${params.skuId} is not available in ${market.label}`);
  }

  const provider = params.provider ?? market.preferredWebProvider;
  const returnBase = config.returnUrl ?? "ripe://billing";
  const successUrl = resolveCheckoutReturnUrl(params.successUrl, returnBase, "success");
  const cancelUrl = resolveCheckoutReturnUrl(params.cancelUrl, returnBase, "cancel");

  if (provider === "razorpay") {
    if (!config.razorpayKeyId || !config.razorpayKeySecret) {
      throw new ApiError("ai_unavailable", "Razorpay UPI checkout is not configured on this server.");
    }
    const authToken = Buffer.from(`${config.razorpayKeyId}:${config.razorpayKeySecret}`).toString("base64");
    const expireBy = Math.floor(Date.now() / 1000) + 1800;
    const res = await fetchFn(RAZORPAY_PAYMENT_LINKS_URL, {
      method: "POST",
      headers: {
        Authorization: `Basic ${authToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        amount: toMinorUnits(plan.priceAmount, false), // Razorpay INR always uses paise
        currency: market.currencyCode,
        description: `Ripe Pro — ${plan.title}`,
        customer: {
          email: params.user.email,
          name: params.user.name,
        },
        notify: { sms: false, email: true },
        notes: {
          userId: params.user.id,
          productId: plan.skuId,
          countryCode: market.id,
        },
        expire_by: expireBy,
        callback_url: successUrl,
        callback_method: "get",
      }),
    });
    const data = (await res.json().catch(() => null)) as {
      id?: string;
      short_url?: string;
      error?: { description?: string };
    } | null;
    if (!res.ok || !data?.short_url || !data.id) {
      throw new ApiError(
        "upstream_failed",
        data?.error?.description ?? `Razorpay checkout failed (${res.status})`,
      );
    }
    return {
      provider: "razorpay",
      checkoutUrl: data.short_url,
      sessionId: data.id,
      expiresAt: new Date(expireBy * 1000).toISOString(),
    };
  }

  if (!config.stripeSecretKey) {
    throw new ApiError("ai_unavailable", "Stripe web checkout is not configured on this server.");
  }

  const form = buildStripeCheckoutForm({
    user: params.user,
    plan,
    currencyCode: market.currencyCode.toLowerCase(),
    zeroDecimalCurrency: market.zeroDecimalCurrency,
    mappedPriceId: config.stripePriceMap?.[plan.skuId],
    successUrl,
    cancelUrl,
  });

  const res = await fetchFn(`${STRIPE_API_BASE}/checkout/sessions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.stripeSecretKey}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: form.toString(),
  });
  const data = (await res.json().catch(() => null)) as {
    id?: string;
    url?: string;
    expires_at?: number;
    error?: { message?: string };
  } | null;
  if (!res.ok || !data?.url || !data.id) {
    throw new ApiError(
      "upstream_failed",
      data?.error?.message ?? `Stripe checkout failed (${res.status})`,
    );
  }
  return {
    provider: "stripe",
    checkoutUrl: data.url,
    sessionId: data.id,
    expiresAt: data.expires_at ? new Date(data.expires_at * 1000).toISOString() : undefined,
  };
}

function buildStripeCheckoutForm(params: {
  user: AuthSessionUser;
  plan: PricingPlan;
  currencyCode: string;
  zeroDecimalCurrency?: boolean;
  mappedPriceId?: string;
  successUrl: string;
  cancelUrl: string;
}): URLSearchParams {
  const { user, plan, currencyCode, zeroDecimalCurrency, mappedPriceId, successUrl, cancelUrl } = params;
  const form = new URLSearchParams();
  const isRecurring = plan.billingMode === "auto_renewing";
  form.set("mode", isRecurring ? "subscription" : "payment");
  form.set("client_reference_id", user.id);
  form.set("customer_email", user.email);
  form.set("success_url", successUrl);
  form.set("cancel_url", cancelUrl);
  form.set("allow_promotion_codes", "true");
  form.set("metadata[userId]", user.id);
  form.set("metadata[productId]", plan.skuId);

  if (mappedPriceId) {
    form.set("line_items[0][price]", mappedPriceId);
  } else {
    form.set("line_items[0][price_data][currency]", currencyCode);
    form.set(
      "line_items[0][price_data][unit_amount]",
      String(toMinorUnits(plan.priceAmount, zeroDecimalCurrency)),
    );
    form.set("line_items[0][price_data][product_data][name]", `Ripe Pro — ${plan.title}`);
    if (isRecurring) {
      const interval = plan.period === "annual" ? "year" : "month";
      const intervalCount = plan.period === "3_months" ? "3" : "1";
      form.set("line_items[0][price_data][recurring][interval]", interval);
      form.set("line_items[0][price_data][recurring][interval_count]", intervalCount);
    }
  }
  form.set("line_items[0][quantity]", "1");

  if (isRecurring) {
    form.set("subscription_data[metadata][userId]", user.id);
    form.set("subscription_data[metadata][productId]", plan.skuId);
    if (plan.trialDays > 0) {
      form.set("subscription_data[trial_period_days]", String(plan.trialDays));
    }
  }
  return form;
}

type RevenueCatSubscriberPayload = {
  subscriber?: {
    entitlements?: Record<
      string,
      {
        expires_date?: string | null;
        product_identifier?: string;
        purchase_date?: string;
      }
    >;
    subscriptions?: Record<
      string,
      {
        expires_date?: string | null;
        period_type?: string;
        billing_issues_detected_at?: string | null;
        unsubscribe_detected_at?: string | null;
      }
    >;
  };
};

/**
 * Reconciles a user's entitlement directly against RevenueCat's REST API
 * when `REVENUECAT_SECRET_API_KEY` is configured.
 */
export async function syncRevenueCatEntitlement(params: {
  db: Db;
  valkey?: ValkeyClient | null;
  userId: string;
  revenuecatApiKey?: string;
  fetchImpl?: typeof fetch;
}): Promise<"revenuecat_api" | "database"> {
  if (!params.revenuecatApiKey) return "database";

  const fetchFn = params.fetchImpl ?? fetch;
  // Always look up the authenticated user's own RevenueCat app_user_id to prevent
  // cross-account subscription claims.
  const res = await fetchFn(
    `${REVENUECAT_SUBSCRIBERS_URL}/${encodeURIComponent(params.userId)}`,
    {
      method: "GET",
      headers: {
        Authorization: `Bearer ${params.revenuecatApiKey}`,
        Accept: "application/json",
      },
    },
  );
  if (!res.ok) {
    if (res.status === 404) return "database";
    throw new ApiError("upstream_failed", `RevenueCat sync failed (${res.status})`);
  }

  const payload = (await res.json()) as RevenueCatSubscriberPayload;
  const proEntitlement = payload.subscriber?.entitlements?.[PRO_ENTITLEMENT_ID];
  if (!proEntitlement) return "revenuecat_api";

  const productId = proEntitlement.product_identifier ?? SKU_IDS.proAnnualTrial14d;
  const subMeta = payload.subscriber?.subscriptions?.[productId];
  const expiresAt = proEntitlement.expires_date ? new Date(proEntitlement.expires_date) : null;
  const now = Date.now();
  const isExpired = expiresAt !== null && expiresAt.getTime() <= now;

  let status: "trialing" | "active" | "grace" | "expired" | "canceled" = "active";
  if (isExpired) {
    status = "expired";
  } else if (subMeta?.billing_issues_detected_at) {
    status = "grace";
  } else if (subMeta?.period_type === "trial") {
    status = "trialing";
  } else if (subMeta?.unsubscribe_detected_at) {
    // Still within paid period before expiration, mark active or canceled?
    // RevenueCat keeps entitlement active until expires_date; keep active until expired.
    status = "active";
  }

  await upsertSubscription(params.db, params.valkey, {
    userId: params.userId,
    source: "revenuecat",
    externalId: params.userId,
    productId,
    status,
    expiresAt,
    rawPayload: payload,
  });

  return "revenuecat_api";
}

export function resolveFallbackExpiry(productId: string, now = Date.now()): Date {
  return new Date(now + getSkuDurationDays(productId) * DAY_MS);
}

/**
 * Best-effort cancellation of a user's active Stripe subscription during account deletion.
 * Accepts either a `sub_...` ID or a `cs_...` Checkout Session ID.
 */
export async function cancelStripeSubscription(params: {
  externalId: string | null | undefined;
  stripeSecretKey?: string;
  fetchImpl?: typeof fetch;
}): Promise<boolean> {
  const { externalId, stripeSecretKey } = params;
  if (!externalId || !stripeSecretKey) return false;
  const fetchFn = params.fetchImpl ?? fetch;

  let subscriptionId = externalId.startsWith("sub_") ? externalId : null;
  if (!subscriptionId && externalId.startsWith("cs_")) {
    const sessionRes = await fetchFn(
      `${STRIPE_API_BASE}/checkout/sessions/${encodeURIComponent(externalId)}`,
      {
        method: "GET",
        headers: { Authorization: `Bearer ${stripeSecretKey}` },
      },
    ).catch((err: unknown) => {
      console.warn("[billing] failed to fetch Stripe checkout session:", externalId, err);
      return null;
    });
    if (sessionRes?.ok) {
      const data = (await sessionRes.json().catch(() => null)) as {
        subscription?: string | { id?: string } | null;
      } | null;
      if (typeof data?.subscription === "string") {
        subscriptionId = data.subscription;
      } else if (data?.subscription && typeof data.subscription === "object" && data.subscription.id) {
        subscriptionId = data.subscription.id;
      }
    }
  }

  if (!subscriptionId) return false;

  const delRes = await fetchFn(
    `${STRIPE_API_BASE}/subscriptions/${encodeURIComponent(subscriptionId)}`,
    {
      method: "DELETE",
      headers: { Authorization: `Bearer ${stripeSecretKey}` },
    },
  ).catch((err: unknown) => {
    console.warn("[billing] failed to cancel Stripe subscription:", subscriptionId, err);
    return null;
  });

  return Boolean(delRes && (delRes.ok || delRes.status === 404));
}

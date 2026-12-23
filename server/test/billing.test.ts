import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import path from "node:path";
import { describe, test } from "node:test";
import { SKU_IDS } from "../../shared/pricing/catalog";
import { createApp } from "../src/app";
import { createAuth } from "../src/auth/auth";
import loadFoodStore from "../src/food/fdc/loadStore";
import { loadIndiaStore } from "../src/food/india/indiaStore";
import { createLookupCache } from "../src/services/cache";
import { createFoodService } from "../src/services/foods";
import { createPhotoStore } from "../src/services/photos";
import { fakeAi, openTestDb } from "./helpers";

const foodDb = loadFoodStore(path.join(import.meta.dirname, "..", "data", "food"));
const indiaDb = loadIndiaStore(path.join(import.meta.dirname, "..", "data", "food"));

async function makeBillingServer(options: {
  billingFetch?: typeof fetch;
} = {}) {
  const { db, close } = await openTestDb();
  const { store } = await foodDb;
  const india = await indiaDb;
  const otps: { email: string; otp: string }[] = [];
  const auth = createAuth({
    db,
    secret: "billing-test-secret-with-at-least-32-chars",
    baseURL: "http://localhost:8000",
    onLocalOtp: (email, otp) => otps.push({ email, otp }),
  });
  const cache = createLookupCache(db);
  const rcSecret = "rc-billing-secret";
  const stripeSecret = "whsec_billing_test";
  const razorpaySecret = "rzp_billing_secret";

  const app = createApp({
    db,
    ai: fakeAi([]),
    auth,
    authRequired: true,
    webhookSecrets: {
      revenuecat: rcSecret,
      stripe: stripeSecret,
      razorpay: razorpaySecret,
    },
    billing: {
      revenuecatWebhookAuth: rcSecret,
      revenuecatApiKey: "rc_secret_api_key",
      stripeSecretKey: "sk_test_123",
      stripeWebhookSecret: stripeSecret,
      razorpayKeyId: "rzp_test_id",
      razorpayKeySecret: "rzp_test_secret",
      razorpayWebhookSecret: razorpaySecret,
      returnUrl: "ripe://billing",
    },
    billingFetch: options.billingFetch,
    foods: createFoodService({ store, india, ai: fakeAi([]), cache }),
    cache,
    photos: createPhotoStore({ db }),
  });

  async function call(
    method: string,
    url: string,
    body?: unknown,
    headers: Record<string, string> = {},
  ) {
    const h: Record<string, string> = { ...headers };
    if (body !== undefined && typeof body !== "string") {
      h["Content-Type"] = "application/json";
    }
    const res = await app.request(url, {
      method,
      headers: h,
      body:
        body === undefined
          ? undefined
          : typeof body === "string"
            ? body
            : JSON.stringify(body),
    });
    const text = await res.text();
    return {
      status: res.status,
      json: text ? JSON.parse(text) : null,
    };
  }

  async function signIn(email: string, region = "US") {
    await call("POST", "/api/auth/email-otp/send-verification-otp", { email, type: "sign-in" });
    const otp = otps.filter((o) => o.email === email).at(-1)?.otp;
    assert.ok(otp);
    const verify = await call("POST", "/api/auth/sign-in/email-otp", { email, otp });
    const token = verify.json.token as string;
    if (region !== "IN") {
      await call("POST", "/api/auth/update-user", { region }, { Authorization: `Bearer ${token}` });
    }
    return { token, userId: verify.json.user.id as string };
  }

  return { call, signIn, close, secrets: { rcSecret, stripeSecret, razorpaySecret } };
}

describe("Billing config, web checkout, sync, and webhooks", () => {
  test("GET /v1/billing/config returns localized offerings and CF-IPCountry fallback", async () => {
    const server = await makeBillingServer();
    try {
      const au = await server.call("GET", "/v1/billing/config?country=AU");
      assert.equal(au.status, 200);
      assert.equal(au.json.offering.currencyCode, "AUD");
      assert.equal(au.json.offering.plans[0].priceFormatted, "A$139.99");
      assert.equal(au.json.providers.stripe, true);
      assert.equal(au.json.providers.razorpay, true);

      const cfGb = await server.call("GET", "/v1/billing/config", undefined, {
        "CF-IPCountry": "GB",
      });
      assert.equal(cfGb.status, 200);
      assert.equal(cfGb.json.offering.currencyCode, "GBP");
      assert.equal(cfGb.json.offering.plans[0].priceFormatted, "£89.99");
    } finally {
      await server.close();
    }
  });

  test("POST /v1/me/region updates quota tier between Tier-1 and Tier-3", async () => {
    const server = await makeBillingServer();
    try {
      const { token } = await server.signIn("bob@example.com", "US");
      const headers = { Authorization: `Bearer ${token}` };

      const usMe = await server.call("GET", "/v1/me", undefined, headers);
      assert.equal(usMe.json.quota.tier, "tier1_free");
      assert.equal(usMe.json.quota.limit, 3);

      const switchToIn = await server.call("POST", "/v1/me/region", { region: "in" }, headers);
      assert.equal(switchToIn.status, 200);
      assert.equal(switchToIn.json.region, "IN");
      assert.equal(switchToIn.json.quota.tier, "tier3_free");
      assert.equal(switchToIn.json.quota.limit, 1);
    } finally {
      await server.close();
    }
  });

  test("POST /v1/billing/checkout creates Stripe and Razorpay sessions", async () => {
    const capturedCalls: { url: string; body: string }[] = [];
    const mockFetch: typeof fetch = (input, init) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      const body = typeof init?.body === "string" ? init.body : "";
      capturedCalls.push({ url, body });
      if (url.includes("api.stripe.com")) {
        return Promise.resolve(
          new Response(
            JSON.stringify({ id: "cs_test_123", url: "https://checkout.stripe.com/pay/cs_test_123", expires_at: 1900000000 }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          ),
        );
      }
      return Promise.resolve(
        new Response(
          JSON.stringify({ id: "plink_test_456", short_url: "https://rzp.io/i/plink_test_456" }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );
    };

    const server = await makeBillingServer({ billingFetch: mockFetch });
    try {
      const { token } = await server.signIn("checkout@example.com", "US");
      const headers = { Authorization: `Bearer ${token}` };

      const stripeRes = await server.call(
        "POST",
        "/v1/billing/checkout",
        { skuId: SKU_IDS.proAnnualTrial14d, countryCode: "US" },
        headers,
      );
      assert.equal(stripeRes.status, 200, JSON.stringify(stripeRes.json));
      assert.equal(stripeRes.json.provider, "stripe");
      assert.equal(stripeRes.json.checkoutUrl, "https://checkout.stripe.com/pay/cs_test_123");
      const stripeForm = new URLSearchParams(capturedCalls[0]?.body ?? "");
      assert.equal(stripeForm.get("subscription_data[trial_period_days]"), "14");

      const rzpRes = await server.call(
        "POST",
        "/v1/billing/checkout",
        { skuId: SKU_IDS.indiaIntro3m, countryCode: "IN" },
        headers,
      );
      assert.equal(rzpRes.status, 200, JSON.stringify(rzpRes.json));
      assert.equal(rzpRes.json.provider, "razorpay");
      assert.equal(rzpRes.json.checkoutUrl, "https://rzp.io/i/plink_test_456");
      const rzpBody = JSON.parse(capturedCalls[1]?.body ?? "{}") as { amount?: number; currency?: string };
      assert.equal(rzpBody.amount, 9900);
      assert.equal(rzpBody.currency, "INR");
    } finally {
      await server.close();
    }
  });

  test("POST /v1/billing/sync reconciles RevenueCat REST entitlement", async () => {
    const mockFetch: typeof fetch = (input) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      assert.ok(url.includes("api.revenuecat.com/v1/subscribers/"));
      return Promise.resolve(
        new Response(
          JSON.stringify({
            subscriber: {
              entitlements: {
                pro: {
                  expires_date: new Date(Date.now() + 30 * 86_400_000).toISOString(),
                  product_identifier: SKU_IDS.proAnnualTrial14d,
                },
              },
              subscriptions: {
                [SKU_IDS.proAnnualTrial14d]: {
                  period_type: "trial",
                },
              },
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );
    };

    const server = await makeBillingServer({ billingFetch: mockFetch });
    try {
      const { token } = await server.signIn("rcsync@example.com", "AU");
      const headers = { Authorization: `Bearer ${token}` };

      const syncRes = await server.call("POST", "/v1/billing/sync", { source: "revenuecat" }, headers);
      assert.equal(syncRes.status, 200, JSON.stringify(syncRes.json));
      assert.equal(syncRes.json.syncedFrom, "revenuecat_api");
      assert.equal(syncRes.json.entitlement.isPaid, true);
      assert.equal(syncRes.json.entitlement.status, "trialing");
      assert.equal(syncRes.json.quota.tier, "paid");
    } finally {
      await server.close();
    }
  });

  test("webhooks grant entitlements for RevenueCat NON_RENEWING_PURCHASE, Stripe checkout, and Razorpay 90-day UPI", async () => {
    const server = await makeBillingServer();
    try {
      const rcUser = await server.signIn("india@example.com", "IN");
      const rcHook = await server.call(
        "POST",
        "/v1/webhooks/revenuecat",
        {
          event: {
            id: "evt_rc_nr_1",
            type: "NON_RENEWING_PURCHASE",
            app_user_id: rcUser.userId,
            product_id: SKU_IDS.indiaPrepaidAnnual,
          },
        },
        { Authorization: `Bearer ${server.secrets.rcSecret}` },
      );
      assert.equal(rcHook.status, 200);
      const rcMe = await server.call("GET", "/v1/me", undefined, { Authorization: `Bearer ${rcUser.token}` });
      assert.equal(rcMe.json.entitlement.isPaid, true);
      assert.equal(rcMe.json.entitlement.plan, SKU_IDS.indiaPrepaidAnnual);

      const stripeUser = await server.signIn("stripe@example.com", "US");
      const stripePayload = JSON.stringify({
        id: "evt_stripe_1",
        type: "checkout.session.completed",
        data: {
          object: {
            id: "cs_123",
            mode: "subscription",
            payment_status: "paid",
            client_reference_id: stripeUser.userId,
            metadata: { userId: stripeUser.userId, productId: SKU_IDS.proAnnual },
          },
        },
      });
      const ts = String(Math.floor(Date.now() / 1000));
      const v1 = createHmac("sha256", server.secrets.stripeSecret)
        .update(`${ts}.${stripePayload}`)
        .digest("hex");
      const stripeHook = await server.call("POST", "/v1/webhooks/stripe", stripePayload, {
        "Content-Type": "application/json",
        "stripe-signature": `t=${ts},v1=${v1}`,
      });
      assert.equal(stripeHook.status, 200);
      const stripeMe = await server.call("GET", "/v1/me", undefined, {
        Authorization: `Bearer ${stripeUser.token}`,
      });
      assert.equal(stripeMe.json.entitlement.isPaid, true);
      assert.equal(stripeMe.json.entitlement.source, "stripe");

      const rzpUser = await server.signIn("rzp@example.com", "IN");
      const rzpPayload = JSON.stringify({
        event: "payment_link.paid",
        payload: {
          payment_link: {
            entity: {
              id: "plink_99",
              notes: { userId: rzpUser.userId, productId: SKU_IDS.indiaIntro3m },
            },
          },
        },
      });
      const rzpSig = createHmac("sha256", server.secrets.razorpaySecret)
        .update(rzpPayload)
        .digest("hex");
      const rzpHook = await server.call("POST", "/v1/webhooks/razorpay", rzpPayload, {
        "Content-Type": "application/json",
        "x-razorpay-signature": rzpSig,
      });
      assert.equal(rzpHook.status, 200);
      const rzpMe = await server.call("GET", "/v1/me", undefined, {
        Authorization: `Bearer ${rzpUser.token}`,
      });
      assert.equal(rzpMe.json.entitlement.isPaid, true);
      assert.equal(rzpMe.json.entitlement.plan, SKU_IDS.indiaIntro3m);
      const expiresMs = new Date(rzpMe.json.entitlement.expiresAt).getTime();
      const diffDays = Math.round((expiresMs - Date.now()) / 86_400_000);
      assert.ok(diffDays >= 88 && diffDays <= 91, `expected ~90 days expiry, got ${diffDays}`);
    } finally {
      await server.close();
    }
  });

  test("DELETE /v1/me cancels active Stripe subscription before deleting user", async () => {
    const stripeCalls: { method: string; url: string }[] = [];
    const mockFetch: typeof fetch = (input, init) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      const method = init?.method ?? "GET";
      stripeCalls.push({ method, url });
      if (method === "GET" && url.includes("/v1/checkout/sessions/cs_active_1")) {
        return Promise.resolve(
          new Response(JSON.stringify({ id: "cs_active_1", subscription: "sub_active_99" }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          }),
        );
      }
      if (method === "DELETE" && url.includes("/v1/subscriptions/sub_active_99")) {
        return Promise.resolve(
          new Response(JSON.stringify({ id: "sub_active_99", status: "canceled" }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          }),
        );
      }
      return Promise.resolve(new Response("{}", { status: 404 }));
    };

    const server = await makeBillingServer({ billingFetch: mockFetch });
    try {
      const stripeUser = await server.signIn("delstripe@example.com", "US");
      const stripePayload = JSON.stringify({
        id: "evt_stripe_del",
        type: "checkout.session.completed",
        data: {
          object: {
            id: "cs_active_1",
            mode: "subscription",
            payment_status: "paid",
            client_reference_id: stripeUser.userId,
            metadata: { userId: stripeUser.userId, productId: SKU_IDS.proAnnual },
          },
        },
      });
      const ts = String(Math.floor(Date.now() / 1000));
      const v1 = createHmac("sha256", server.secrets.stripeSecret)
        .update(`${ts}.${stripePayload}`)
        .digest("hex");
      const hook = await server.call("POST", "/v1/webhooks/stripe", stripePayload, {
        "Content-Type": "application/json",
        "stripe-signature": `t=${ts},v1=${v1}`,
      });
      assert.equal(hook.status, 200);

      const del = await server.call("DELETE", "/v1/me", undefined, {
        Authorization: `Bearer ${stripeUser.token}`,
      });
      assert.equal(del.status, 200);
      assert.deepEqual(stripeCalls, [
        { method: "GET", url: "https://api.stripe.com/v1/checkout/sessions/cs_active_1" },
        { method: "DELETE", url: "https://api.stripe.com/v1/subscriptions/sub_active_99" },
      ]);
    } finally {
      await server.close();
    }
  });

  test("rejects Razorpay failed payments, stale Stripe signatures, and cross-user rcAppUserId sync", async () => {
    const lookedUpUrls: string[] = [];
    const mockFetch: typeof fetch = (input) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      lookedUpUrls.push(url);
      return Promise.resolve(new Response("{}", { status: 404 }));
    };

    const server = await makeBillingServer({ billingFetch: mockFetch });
    try {
      const user = await server.signIn("security@example.com", "IN");
      const headers = { Authorization: `Bearer ${user.token}` };

      // 1. Razorpay payment.failed must NOT grant Pro.
      const failedPayload = JSON.stringify({
        event: "payment.failed",
        payload: {
          payment: {
            entity: {
              id: "pay_fail_1",
              notes: { userId: user.userId, productId: SKU_IDS.indiaIntro3m },
            },
          },
        },
      });
      const rzpSig = createHmac("sha256", server.secrets.razorpaySecret)
        .update(failedPayload)
        .digest("hex");
      const failHook = await server.call("POST", "/v1/webhooks/razorpay", failedPayload, {
        "Content-Type": "application/json",
        "x-razorpay-signature": rzpSig,
      });
      assert.equal(failHook.status, 200);
      const afterFailMe = await server.call("GET", "/v1/me", undefined, headers);
      assert.equal(afterFailMe.json.entitlement.isPaid, false);

      // 2. Stripe webhook with stale timestamp (>5 min) must be rejected.
      const staleTs = String(Math.floor(Date.now() / 1000) - 600);
      const staleBody = JSON.stringify({ id: "evt_stale", type: "checkout.session.completed" });
      const staleSig = createHmac("sha256", server.secrets.stripeSecret)
        .update(`${staleTs}.${staleBody}`)
        .digest("hex");
      const staleHook = await server.call("POST", "/v1/webhooks/stripe", staleBody, {
        "Content-Type": "application/json",
        "stripe-signature": `t=${staleTs},v1=${staleSig}`,
      });
      assert.equal(staleHook.status, 401);

      // 3. POST /v1/billing/sync ignores an unknown/foreign rcAppUserId field and looks up the signed-in userId.
      await server.call("POST", "/v1/billing/sync", { source: "revenuecat", rcAppUserId: "victim-user-id" }, headers);
      assert.equal(lookedUpUrls.length, 1);
      assert.ok(
        lookedUpUrls[0].endsWith(`/v1/subscribers/${encodeURIComponent(user.userId)}`),
        `expected lookup for own userId, got ${lookedUpUrls[0]}`,
      );
    } finally {
      await server.close();
    }
  });
});

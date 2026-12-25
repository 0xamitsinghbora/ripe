import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { MCP_SCOPES } from "../../shared/mcp";
import { createApp } from "../src/app";
import { createAuth } from "../src/auth/auth";
import { mcpInboxItems, mcpOauthClients, subscriptions, user as userTable, userSyncState } from "../src/db/schema";
import loadFoodStore from "../src/food/fdc/loadStore";
import { loadIndiaStore } from "../src/food/india/indiaStore";
import { issueTokenPair } from "../src/mcp/oauth";
import { createLookupCache } from "../src/services/cache";
import { setEveryonePro } from "../src/services/entitlements";
import { createFoodService } from "../src/services/foods";
import { createPhotoStore } from "../src/services/photos";
import { resolveStrictCheckoutReturnUrl } from "../src/services/billing";
import { fakeAi, openTestDb } from "./helpers";

const foodDb = loadFoodStore(path.join(import.meta.dirname, "..", "data", "food"));
const indiaDb = loadIndiaStore(path.join(import.meta.dirname, "..", "data", "food"));

async function createMcpTestHarness(options?: {
  enabled?: boolean;
  accessMode?: "freemium_funnel" | "pro_only";
  freeWeeklyLogs?: number;
  withAttestation?: boolean;
  stripeSecretKey?: string;
  stripeWebhookSecret?: string;
  billingFetch?: typeof fetch;
}) {
  setEveryonePro(false);
  const { db, close } = await openTestDb();
  const { store } = await foodDb;
  const india = await indiaDb;
  const photoDir = await mkdtemp(path.join(tmpdir(), "ripe-mcp-photos-"));
  const ai = fakeAi([{ answer: "Focus on hitting protein evenly across meals." }]);
  const cache = createLookupCache(db);
  const auth = createAuth({
    db,
    secret: "ripe-test-secret-for-unit-tests-only-32bytes",
    baseURL: "https://api.ripe.app",
  });

  const app = createApp({
    db,
    ai,
    auth,
    authRequired: true,
    foods: createFoodService({ store, india, ai, cache }),
    cache,
    photos: createPhotoStore({ db, directory: photoDir }),
    attestationVerifier: options?.withAttestation ? () => false : undefined,
    webhookSecrets: options?.stripeWebhookSecret ? { stripe: options.stripeWebhookSecret } : undefined,
    billing: options?.stripeSecretKey
      ? {
          stripeSecretKey: options.stripeSecretKey,
          stripeWebhookSecret: options.stripeWebhookSecret,
        }
      : undefined,
    billingFetch: options?.billingFetch,
    mcp: {
      enabled: options?.enabled ?? true,
      accessMode: options?.accessMode ?? "freemium_funnel",
      publicBaseUrl: "https://api.ripe.app",
      freeWeeklyLogs: options?.freeWeeklyLogs ?? 3,
      allowedReturnOrigins: ["https://ripe.app", "https://chatgpt.com", "https://gemini.google.com"],
      allowLocalhost: false,
    },
  });

  await db.insert(mcpOauthClients).values({
    clientId: "chatgpt-test",
    name: "ChatGPT Test",
    redirectUris: ["https://chatgpt.com/aip/callback"],
    allowedScopes: [...MCP_SCOPES],
  });

  async function createUserWithToken(id: string, region = "US", scopes = [...MCP_SCOPES]) {
    await db.insert(userTable).values({
      id,
      name: `User ${id}`,
      email: `${id}@example.com`,
      emailVerified: true,
      region,
    });
    const pair = await issueTokenPair({
      db,
      userId: id,
      clientId: "chatgpt-test",
      scopes,
    });
    return pair;
  }

  async function mcpCall(accessToken: string, method: string, params: Record<string, unknown> = {}) {
    const res = await app.request("/mcp", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    });
    const text = await res.text();
    const json = text ? (JSON.parse(text) as { result?: Record<string, unknown>; error?: unknown }) : null;
    return { status: res.status, headers: res.headers, json, text };
  }

  return { app, db, ai, close, createUserWithToken, mcpCall };
}

describe("resolveStrictCheckoutReturnUrl", () => {
  const allowed = ["https://ripe.app", "https://chatgpt.com", "https://gemini.google.com"];

  it("allows only exact HTTPS origins from allowlist and rejects evil hosts", () => {
    assert.equal(
      resolveStrictCheckoutReturnUrl("https://chatgpt.com/c/123", allowed, "https://ripe.app/done"),
      "https://chatgpt.com/c/123",
    );
    assert.equal(
      resolveStrictCheckoutReturnUrl("https://evil.example.com/phish", allowed, "https://ripe.app/done"),
      "https://ripe.app/done",
    );
    assert.equal(
      resolveStrictCheckoutReturnUrl("https://chatgpt.com@evil.com/x", allowed, "https://ripe.app/done"),
      "https://ripe.app/done",
    );
    assert.equal(
      resolveStrictCheckoutReturnUrl("http://chatgpt.com/insecure", allowed, "https://ripe.app/done"),
      "https://ripe.app/done",
    );
  });
});

describe("MCP Server (/mcp)", () => {
  it("returns 401 with WWW-Authenticate metadata when missing bearer token, and respects MCP_ENABLED=false", async () => {
    const h = await createMcpTestHarness({ enabled: true });
    try {
      const res = await h.app.request("/mcp", { method: "POST" });
      assert.equal(res.status, 401);
      const authHeader = res.headers.get("www-authenticate") ?? "";
      assert.match(authHeader, /oauth-protected-resource/);
    } finally {
      await h.close();
    }

    const disabled = await createMcpTestHarness({ enabled: false });
    try {
      const res = await disabled.app.request("/mcp", { method: "POST" });
      assert.equal(res.status, 503);
    } finally {
      await disabled.close();
    }
  });

  it("exempts /mcp from mobile X-App-Attest while keeping /v1/* protected", async () => {
    const h = await createMcpTestHarness({ withAttestation: true });
    try {
      const v1Res = await h.app.request("/v1/me");
      assert.equal(v1Res.status, 403);

      const { accessToken } = await h.createUserWithToken("u-attest");
      const mcpRes = await h.mcpCall(accessToken, "tools/list");
      assert.equal(mcpRes.status, 200);
      const tools = (mcpRes.json?.result?.tools as { name: string }[] | undefined) ?? [];
      assert.ok(tools.some((t) => t.name === "get_today_summary"));
      assert.ok(tools.some((t) => t.name === "log_meal_structured"));
      assert.ok(tools.some((t) => t.name === "get_upgrade_checkout"));
    } finally {
      await h.close();
    }
  });

  it("enforces freemium_funnel: 3 free weekly logs, 4th returns upgradeRequired, 0 Gemini calls", async () => {
    let checkoutCreated = 0;
    const mockFetch: typeof fetch = (url) => {
      const target = typeof url === "string" ? url : url instanceof URL ? url.href : url.url;
      assert.match(target, /stripe\.com/);
      checkoutCreated++;
      return Promise.resolve(
        new Response(
          JSON.stringify({ id: "cs_test_123", url: "https://checkout.stripe.com/pay/cs_test_123" }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );
    };

    const h = await createMcpTestHarness({
      accessMode: "freemium_funnel",
      freeWeeklyLogs: 3,
      stripeSecretKey: "sk_test_mock",
      billingFetch: mockFetch,
    });
    try {
      const { accessToken } = await h.createUserWithToken("u-free", "US");

      // Free logs 1..3 succeed deterministically.
      for (let i = 1; i <= 3; i++) {
        const res = await h.mcpCall(accessToken, "tools/call", {
          name: "log_meal_structured",
          arguments: {
            idempotencyKey: `meal-idem-${i}`,
            name: `Meal ${i}`,
            items: [{ name: "Eggs", grams: 100, calories: 155, protein: 13, carbs: 1, fat: 11 }],
          },
        });
        assert.equal(res.status, 200);
        const content = res.json?.result?.structuredContent as Record<string, unknown>;
        assert.equal(content.queued, true);
      }

      // 4th log triggers paywall with signed Stripe checkout URL.
      const fourth = await h.mcpCall(accessToken, "tools/call", {
        name: "log_meal_structured",
        arguments: {
          idempotencyKey: "meal-idem-4",
          name: "Meal 4",
          items: [{ name: "Eggs", grams: 100, calories: 155, protein: 13, carbs: 1, fat: 11 }],
        },
      });
      const payload = fourth.json?.result?.structuredContent as Record<string, unknown>;
      assert.equal(payload.upgradeRequired, true);
      assert.equal(payload.provider, "stripe");
      assert.equal(payload.checkoutUrl, "https://checkout.stripe.com/pay/cs_test_123");
      assert.equal(checkoutCreated, 1);

      // Zero Gemini calls made during free-tier usage & paywall gate.
      const coach = await h.mcpCall(accessToken, "tools/call", {
        name: "ask_ripe_coach",
        arguments: { question: "What should I eat for dinner?" },
      });
      const coachPayload = coach.json?.result?.structuredContent as Record<string, unknown>;
      assert.equal(coachPayload.upgradeRequired, true);
      assert.equal(h.ai.prompts.length, 0);

      // Check summary includes the 3 pending inbox meals immediately.
      const summary = await h.mcpCall(accessToken, "tools/call", {
        name: "get_today_summary",
        arguments: {},
      });
      const summaryData = summary.json?.result?.structuredContent as {
        consumedToday: { calories: number; mealCount: number };
        pendingInbox: { meals: number };
      };
      assert.equal(summaryData.consumedToday.mealCount, 3);
      assert.equal(summaryData.consumedToday.calories, 465);
      assert.equal(summaryData.pendingInbox.meals, 3);
    } finally {
      await h.close();
    }
  });

  it("prevents double-billing active RevenueCat subscribers", async () => {
    let fetchCalled = false;
    const h = await createMcpTestHarness({
      stripeSecretKey: "sk_test_mock",
      billingFetch: () => {
        fetchCalled = true;
        return Promise.reject(new Error("Should not call Stripe for an active RevenueCat subscriber"));
      },
    });
    try {
      const { accessToken } = await h.createUserWithToken("u-rc", "US");
      await h.db.insert(subscriptions).values({
        userId: "u-rc",
        source: "revenuecat",
        productId: "ripe_pro_annual",
        status: "active",
        expiresAt: new Date(Date.now() + 86_400_000 * 30),
      });

      const res = await h.mcpCall(accessToken, "tools/call", {
        name: "get_upgrade_checkout",
        arguments: {},
      });
      const data = res.json?.result?.structuredContent as Record<string, unknown>;
      assert.equal(data.upgradeRequired, false);
      assert.equal(data.alreadySubscribed, true);
      assert.equal(data.source, "revenuecat");
      assert.equal(fetchCalled, false);
    } finally {
      await h.close();
    }
  });

  it("unlocks Pro immediately after a signed Stripe webhook", async () => {
    const webhookSecret = "whsec_test_secret_123456";
    const h = await createMcpTestHarness({
      accessMode: "pro_only",
      stripeWebhookSecret: webhookSecret,
    });
    try {
      const { accessToken } = await h.createUserWithToken("u-webhook", "US");

      // Blocked initially under pro_only mode.
      const before = await h.mcpCall(accessToken, "tools/call", {
        name: "get_today_summary",
        arguments: {},
      });
      assert.equal((before.json?.result?.structuredContent as Record<string, unknown>).upgradeRequired, true);

      // Fire signed Stripe checkout.session.completed webhook.
      const rawBody = JSON.stringify({
        type: "checkout.session.completed",
        data: {
          object: {
            id: "cs_live_1",
            subscription: "sub_live_1",
            metadata: { userId: "u-webhook", productId: "ripe_pro_global_annual" },
          },
        },
      });
      const ts = Math.floor(Date.now() / 1000);
      const sig = createHmac("sha256", webhookSecret).update(`${ts}.${rawBody}`).digest("hex");
      const hookRes = await h.app.request("/v1/webhooks/stripe", {
        method: "POST",
        headers: { "Content-Type": "application/json", "stripe-signature": `t=${ts},v1=${sig}` },
        body: rawBody,
      });
      assert.equal(hookRes.status, 200);

      // Next MCP call immediately succeeds as Pro.
      const after = await h.mcpCall(accessToken, "tools/call", {
        name: "get_today_summary",
        arguments: {},
      });
      const afterData = after.json?.result?.structuredContent as Record<string, unknown>;
      assert.equal(afterData.tier, "pro");
      assert.equal(afterData.upgradeRequired, undefined);
    } finally {
      await h.close();
    }
  });

  it("keeps MCP inbox writes idempotent and isolated from PUT /v1/sync/state", async () => {
    const h = await createMcpTestHarness();
    try {
      const userA = await h.createUserWithToken("u-a", "IN");
      await h.db.insert(subscriptions).values({
        userId: "u-a",
        source: "promo",
        productId: "ripe_pro_annual",
        status: "active",
      });

      const first = await h.mcpCall(userA.accessToken, "tools/call", {
        name: "log_meal_structured",
        arguments: {
          idempotencyKey: "dup-key-123",
          name: "Paneer Bhurji",
          items: [{ name: "Paneer", grams: 150, calories: 390, protein: 27, carbs: 6, fat: 30 }],
        },
      });
      const retry = await h.mcpCall(userA.accessToken, "tools/call", {
        name: "log_meal_structured",
        arguments: {
          idempotencyKey: "dup-key-123",
          name: "Paneer Bhurji",
          items: [{ name: "Paneer", grams: 150, calories: 390, protein: 27, carbs: 6, fat: 30 }],
        },
      });
      const firstData = first.json?.result?.structuredContent as { inboxItemId: string; duplicate: boolean };
      const retryData = retry.json?.result?.structuredContent as { inboxItemId: string; duplicate: boolean };
      assert.equal(firstData.duplicate, false);
      assert.equal(retryData.duplicate, true);
      assert.equal(firstData.inboxItemId, retryData.inboxItemId);

      // Simulate offline full-blob write to user_sync_state: inbox item must remain intact.
      await h.db.insert(userSyncState).values({
        userId: "u-a",
        mealLogs: { meals: [], mealItems: [] },
      });
      const rows = await h.db.select().from(mcpInboxItems);
      assert.equal(rows.length, 1);
      assert.equal(rows[0]?.status, "pending");
    } finally {
      await h.close();
    }
  });

  it("blocks cross-user return URL open redirects on /checkout/return", async () => {
    const h = await createMcpTestHarness();
    try {
      const evil = await h.app.request("/checkout/return?status=success&returnTo=https://evil.example/steal");
      assert.equal(evil.status, 200);
      const evilHtml = await evil.text();
      assert.ok(!evilHtml.includes("evil.example"));

      const good = await h.app.request("/checkout/return?status=success&returnTo=https://chatgpt.com/c/abc");
      assert.equal(good.status, 200);
      const goodHtml = await good.text();
      assert.ok(goodHtml.includes("https://chatgpt.com/c/abc"));
    } finally {
      await h.close();
    }
  });

  it("enforces OAuth scope boundaries and deterministic free feasibility/recipe miss behavior", async () => {
    const h = await createMcpTestHarness({ accessMode: "freemium_funnel" });
    try {
      const readOnly = await h.createUserWithToken("u-ro", "IN", ["nutrition:read", "plans:read"]);

      // Read-only token cannot call nutrition:write tool.
      const deniedWrite = await h.mcpCall(readOnly.accessToken, "tools/call", {
        name: "log_meal_structured",
        arguments: {
          idempotencyKey: "ro-attempt-1",
          name: "Oats",
          items: [{ name: "Oats", grams: 50, calories: 190, protein: 7, carbs: 32, fat: 3 }],
        },
      });
      assert.equal(deniedWrite.json?.result?.isError, true);
      const deniedData = deniedWrite.json.result.structuredContent as { error: string; requiredScope: string };
      assert.equal(deniedData.error, "insufficient_scope");
      assert.equal(deniedData.requiredScope, "nutrition:write");

      // Deterministic 1-day feasibility succeeds with 0 Gemini calls.
      const feas = await h.mcpCall(readOnly.accessToken, "tools/call", {
        name: "check_meal_feasibility",
        arguments: {
          dietaryPreference: "vegetarian",
          monthlyBudget: "6000",
          targetCalories: 2000,
          targetProteinG: 90,
          isIndianRegion: true,
        },
      });
      assert.equal(feas.status, 200);
      const feasData = feas.json?.result?.structuredContent as { feasible: boolean };
      assert.equal(typeof feasData.feasible, "boolean");

      // Free recipe library miss returns upgradeRequired with 0 Gemini calls.
      const recipeMiss = await h.mcpCall(readOnly.accessToken, "tools/call", {
        name: "get_meal_recipe",
        arguments: {
          mealName: "Unusual Space Stew",
          foods: [{ name: "rare cosmic bean", grams: 200 }],
          dietaryPreference: "vegetarian",
        },
      });
      assert.equal((recipeMiss.json?.result?.structuredContent as { upgradeRequired?: boolean }).upgradeRequired, true);
      assert.equal(h.ai.prompts.length, 0);
    } finally {
      await h.close();
    }
  });

  it("enforces cross-user isolation on GET /v1/sync/inbox and POST /v1/sync/inbox/ack", async () => {
    const h = await createMcpTestHarness({ accessMode: "freemium_funnel", freeWeeklyLogs: 3 });
    try {
      const otpByEmail = new Map<string, string>();
      const localAuth = createAuth({
        db: h.db,
        secret: "ripe-test-secret-for-unit-tests-only-32bytes",
        baseURL: "https://api.ripe.app",
        onLocalOtp: (email, otp) => otpByEmail.set(email, otp),
      });
      const { store } = await foodDb;
      const india = await indiaDb;
      const photoDir = await mkdtemp(path.join(tmpdir(), "ripe-idor-photos-"));
      const cache = createLookupCache(h.db);
      const localApp = createApp({
        db: h.db,
        ai: h.ai,
        auth: localAuth,
        authRequired: true,
        foods: createFoodService({ store, india, ai: h.ai, cache }),
        cache,
        photos: createPhotoStore({ db: h.db, directory: photoDir }),
        mcp: {
          enabled: true,
          accessMode: "freemium_funnel",
          publicBaseUrl: "https://api.ripe.app",
          freeWeeklyLogs: 3,
          allowLocalhost: false,
        },
      });

      const signIn = async (email: string) => {
        await localApp.request("/api/auth/email-otp/send-verification-otp", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, type: "sign-in" }),
        });
        const res = await localApp.request("/api/auth/sign-in/email-otp", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, otp: otpByEmail.get(email) ?? "" }),
        });
        return (await res.json()) as { token: string; user: { id: string } };
      };

      const userA = await signIn("inbox-a@example.com");
      const userB = await signIn("inbox-b@example.com");

      const [inserted] = await h.db
        .insert(mcpInboxItems)
        .values({
          userId: userA.user.id,
          kind: "meal_log",
          idempotencyKey: "idor-meal-1",
          payload: {
            name: "Private Meal",
            loggedAt: Date.now(),
            items: [{ name: "Dal", grams: 150, calories: 180, protein: 11, carbs: 26, fat: 3 }],
          },
          sourceHost: "chatgpt",
          status: "pending",
        })
        .returning({ id: mcpInboxItems.id });
      const itemId = inserted.id;

      // User B sees empty inbox and cannot ack User A's item.
      const bInbox = await localApp.request("/v1/sync/inbox", {
        headers: { Authorization: `Bearer ${userB.token}` },
      });
      assert.equal(bInbox.status, 200);
      assert.equal(((await bInbox.json()) as { items: unknown[] }).items.length, 0);

      const bAck = await localApp.request("/v1/sync/inbox/ack", {
        method: "POST",
        headers: { Authorization: `Bearer ${userB.token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ ids: [itemId] }),
      });
      assert.equal(bAck.status, 200);
      assert.equal(((await bAck.json()) as { acknowledged: number }).acknowledged, 0);

      // User A still sees the item, acks it, and then sees an empty inbox.
      const aInbox = await localApp.request("/v1/sync/inbox", {
        headers: { Authorization: `Bearer ${userA.token}` },
      });
      assert.equal(aInbox.status, 200);
      const aItems = ((await aInbox.json()) as { items: { id: string }[] }).items;
      assert.equal(aItems.length, 1);
      assert.equal(aItems[0]?.id, itemId);

      const aAck = await localApp.request("/v1/sync/inbox/ack", {
        method: "POST",
        headers: { Authorization: `Bearer ${userA.token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ ids: [itemId] }),
      });
      assert.equal(aAck.status, 200);
      assert.equal(((await aAck.json()) as { acknowledged: number }).acknowledged, 1);

      const aInboxAfter = await localApp.request("/v1/sync/inbox", {
        headers: { Authorization: `Bearer ${userA.token}` },
      });
      assert.equal(((await aInboxAfter.json()) as { items: unknown[] }).items.length, 0);
    } finally {
      await h.close();
    }
  });
});

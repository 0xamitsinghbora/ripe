import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { eq } from "drizzle-orm";
import { DAY_MS } from "../../shared/math";
import { MCP_SCOPES } from "../../shared/mcp";
import { createApp } from "../src/app";
import { createAuth } from "../src/auth/auth";
import { mcpOauthClients, quotaUsage, user as userTable } from "../src/db/schema";
import loadFoodStore from "../src/food/fdc/loadStore";
import { loadIndiaStore } from "../src/food/india/indiaStore";
import { isDcrRedirectUriAllowed } from "../src/mcp/dcr";
import {
  buildPendingLogsCheckInEmail,
  buildPhotoLogHookEmail,
  buildPlanReadyEmail,
  buildTrialEndingEmail,
} from "../src/mcp/lifecycleEmails";
import { issueTokenPair } from "../src/mcp/oauth";
import { budgetQuickRepliesForRegion } from "../src/mcp/onboardingStep";
import { createServerAnalytics } from "../src/services/analytics";
import { createLookupCache } from "../src/services/cache";
import { setEveryonePro } from "../src/services/entitlements";
import { createFoodService } from "../src/services/foods";
import { createPhotoStore } from "../src/services/photos";
import { fakeAi, openTestDb } from "./helpers";

const foodDb = loadFoodStore(path.join(import.meta.dirname, "..", "data", "food"));
const indiaDb = loadIndiaStore(path.join(import.meta.dirname, "..", "data", "food"));

async function makeV2Harness(options?: {
  googleOAuth?: boolean;
  appleOAuth?: boolean;
  freeTrialDays?: number;
  stripeSecretKey?: string;
  billingFetch?: typeof fetch;
}) {
  setEveryonePro(false);
  const { db, close } = await openTestDb();
  const { store } = await foodDb;
  const india = await indiaDb;
  const photoDir = await mkdtemp(path.join(tmpdir(), "ripe-mcp-v2-"));
  const ai = fakeAi([]);
  const cache = createLookupCache(db);
  const events: { event: string; properties?: Record<string, unknown> }[] = [];
  const analytics = createServerAnalytics({
    hasConsent: () => true,
    client: {
      capture: (msg) => events.push({ event: msg.event, properties: msg.properties }),
      identify: () => undefined,
      captureException: () => undefined,
    },
  });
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
    authProviders: {
      googleOAuth: options?.googleOAuth ?? true,
      appleOAuth: options?.appleOAuth ?? true,
    },
    foods: createFoodService({ store, india, ai, cache }),
    cache,
    photos: createPhotoStore({ db, directory: photoDir }),
    analytics,
    billing: options?.stripeSecretKey ? { stripeSecretKey: options.stripeSecretKey } : undefined,
    billingFetch: options?.billingFetch,
    mcp: {
      enabled: true,
      accessMode: "trial_21d",
      publicBaseUrl: "https://api.ripe.app",
      freeTrialDays: options?.freeTrialDays ?? 7,
      dcrAllowedHosts: ["oauth-redirect.googleusercontent.com", "chatgpt.com", "claude.ai"],
      allowedReturnOrigins: ["https://ripe.app", "https://chatgpt.com", "https://gemini.google.com"],
      iosStoreUrl: "https://apps.apple.com/app/ripe/id1234567890",
      androidStoreUrl: "https://play.google.com/store/apps/details?id=com.ripe.app",
      allowLocalhost: false,
    },
  });

  await db.insert(mcpOauthClients).values({
    clientId: "chatgpt-test-client",
    name: "ChatGPT",
    redirectUris: ["https://chatgpt.com/connector/oauth/test"],
    allowedScopes: [...MCP_SCOPES],
  });

  async function createUserToken(id: string, region = "AU") {
    await db.insert(userTable).values({
      id,
      name: `User ${id}`,
      email: `${id}@example.com`,
      emailVerified: true,
      region,
    });
    return issueTokenPair({ db, userId: id, clientId: "chatgpt-test-client", scopes: [...MCP_SCOPES] });
  }

  async function mcpCall(token: string, method: string, params: Record<string, unknown> = {}) {
    const res = await app.request("/mcp", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    });
    const text = await res.text();
    const json = text ? (JSON.parse(text) as { result?: Record<string, unknown> }) : null;
    return { status: res.status, json };
  }

  return { app, db, ai, events, close, createUserToken, mcpCall };
}

describe("MCP v2 Consumer Funnel", () => {
  it("validates DCR redirect host allowlist strictly", () => {
    const allowed = ["oauth-redirect.googleusercontent.com", "chatgpt.com", "claude.ai"];
    assert.equal(isDcrRedirectUriAllowed("https://chatgpt.com/connector/oauth/abc", allowed, false), true);
    assert.equal(isDcrRedirectUriAllowed("https://oauth-redirect.googleusercontent.com/r/x", allowed, false), true);
    assert.equal(isDcrRedirectUriAllowed("https://evil.example/callback", allowed, false), false);
    assert.equal(isDcrRedirectUriAllowed("http://chatgpt.com/insecure", allowed, false), false);
    assert.equal(isDcrRedirectUriAllowed("https://chatgpt.com@evil.example/x", allowed, false), false);
  });

  it("returns region-aware budget quick replies and clean lifecycle email templates", () => {
    assert.ok(budgetQuickRepliesForRegion("AU").every((r) => r.startsWith("A$")));
    assert.ok(budgetQuickRepliesForRegion("GB").every((r) => r.startsWith("£")));
    assert.ok(budgetQuickRepliesForRegion("CA").every((r) => r.startsWith("C$")));
    assert.ok(budgetQuickRepliesForRegion("SG").every((r) => r.startsWith("S$")));
    assert.ok(budgetQuickRepliesForRegion("IN").every((r) => r.startsWith("₹")));
    assert.ok(budgetQuickRepliesForRegion("US").every((r) => r.startsWith("$")));

    assert.ok(
      buildPlanReadyEmail({ calories: 2100, proteinG: 150, openPlanUrl: "https://api.ripe.app/open/plan", trialDays: 7 })
        .subject.includes("2100 kcal"),
    );
    assert.ok(buildPhotoLogHookEmail({ openLogUrl: "https://api.ripe.app/open/log" }).text.includes("3 seconds"));
    assert.ok(
      buildPendingLogsCheckInEmail({ pendingCount: 2, openPlanUrl: "https://api.ripe.app/open/plan" }).text.includes(
        "2 logged items",
      ),
    );
    assert.ok(
      buildTrialEndingEmail({ trialDays: 7, upgradeUrl: "https://api.ripe.app/open/upgrade" }).subject.includes("7-day"),
    );
  });

  it("advertises registration_endpoint and registers 1-click PKCE clients via POST /oauth/register", async () => {
    const h = await makeV2Harness();
    try {
      const meta = (await (await h.app.request("/.well-known/oauth-authorization-server")).json()) as {
        registration_endpoint?: string;
      };
      assert.equal(meta.registration_endpoint, "https://api.ripe.app/oauth/register");

      const bad = await h.app.request("/oauth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ client_name: "Evil", redirect_uris: ["https://evil.example/cb"] }),
      });
      assert.equal(bad.status, 400);

      const ok = await h.app.request("/oauth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          client_name: "ChatGPT",
          redirect_uris: ["https://chatgpt.com/connector/oauth/xyz123"],
          token_endpoint_auth_method: "none",
        }),
      });
      assert.equal(ok.status, 201);
      const client = (await ok.json()) as { client_id: string; token_endpoint_auth_method: string };
      assert.ok(client.client_id.startsWith("dcr_"));
      assert.equal(client.token_endpoint_auth_method, "none");

      const authRes = await h.app.request(
        `/oauth/authorize?response_type=code&client_id=${client.client_id}&redirect_uri=${encodeURIComponent("https://chatgpt.com/connector/oauth/xyz123")}&code_challenge=${"a".repeat(43)}&code_challenge_method=S256`,
      );
      assert.equal(authRes.status, 401);
      const html = await authRes.text();
      assert.ok(html.includes("Continue with Google"));
      assert.ok(html.includes("Continue with Apple"));
    } finally {
      await h.close();
    }
  });

  it("runs onboarding -> Days 1-3 preview plan ($0 LLM) -> auto-deduped log -> Day-8 paywall", async () => {
    const mockFetch: typeof fetch = () =>
      Promise.resolve(
        new Response(JSON.stringify({ id: "cs_v2", url: "https://checkout.stripe.com/pay/cs_v2" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      );
    const h = await makeV2Harness({ stripeSecretKey: "sk_test_mock", billingFetch: mockFetch });
    try {
      const { accessToken } = await h.createUserToken("u-trial", "US");

      const onboard = await h.mcpCall(accessToken, "tools/call", {
        name: "mcp_onboarding",
        arguments: {
          sex: "male",
          age: 26,
          heightCm: 178,
          weightKg: 78,
          goal: "lose",
          dietaryPreference: "vegetarian",
          monthlyBudget: "350",
          daysPerWeek: 4,
          equipment: ["bodyweight", "dumbbell"],
          isIndianRegion: false,
        },
      });
      const oData = onboard.json?.result?.structuredContent as {
        onboarded: boolean;
        targets: { calories: number; protein: number };
        trial: { active: boolean; daysRemaining: number; totalDays: number };
        ripeApp: { openPlanUrl: string; iosUrl?: string; androidUrl?: string };
      };
      assert.equal(oData.onboarded, true);
      assert.ok(oData.targets.calories >= 1200 && oData.targets.calories <= 4000);
      assert.ok(oData.targets.protein >= 60 && oData.targets.protein <= 300);
      assert.equal(oData.trial.active, true);
      assert.equal(oData.trial.totalDays, 7);
      assert.equal(oData.trial.daysRemaining, 7);
      assert.equal(oData.ripeApp.openPlanUrl, "https://api.ripe.app/open/plan?src=chatgpt");
      assert.equal(oData.ripeApp.iosUrl, "https://apps.apple.com/app/ripe/id1234567890");

      // Non-Pro users get targets + Days 1-3 preview (4 days locked) with 0 Gemini calls!
      const plan = await h.mcpCall(accessToken, "tools/call", {
        name: "get_21_day_plan",
        arguments: { fitnessLevel: "beginner" },
      });
      const pData = plan.json?.result?.structuredContent as {
        durationDays: number;
        previewOnly: boolean;
        lockedDaysCount: number;
        generatedByModel: boolean;
        weeklyProgression: unknown[];
        mealPlan7DayCycle: { days: unknown[]; previewOnly?: boolean };
        workoutPlanWeeklySplit: unknown;
        unlockInApp?: string;
        ripeApp: { markdownLink: string };
      };
      assert.equal(pData.durationDays, 21);
      assert.equal(pData.previewOnly, true);
      assert.equal(pData.mealPlan7DayCycle.days.length, 3);
      assert.equal(pData.lockedDaysCount, 4);
      assert.equal(pData.generatedByModel, false);
      assert.equal(pData.weeklyProgression.length, 3);
      assert.ok(pData.unlockInApp);
      assert.ok(pData.ripeApp.markdownLink.includes("https://api.ripe.app/open/plan?src=chatgpt"));
      assert.equal(h.ai.prompts.length, 0);

      // Logging works without idempotencyKey and includes pain-triggered pending log CTA.
      const log1 = await h.mcpCall(accessToken, "tools/call", {
        name: "log_meal_structured",
        arguments: {
          name: "Greek Yogurt Bowl",
          items: [{ name: "Greek Yogurt", grams: 200, calories: 140, protein: 20, carbs: 8, fat: 2 }],
        },
      });
      const log2 = await h.mcpCall(accessToken, "tools/call", {
        name: "log_meal_structured",
        arguments: {
          name: "Greek Yogurt Bowl",
          items: [{ name: "Greek Yogurt", grams: 200, calories: 140, protein: 20, carbs: 8, fat: 2 }],
        },
      });
      const l1 = log1.json?.result?.structuredContent as { duplicate: boolean; ripeApp: { message: string } };
      assert.equal(l1.duplicate, false);
      assert.ok(l1.ripeApp.message.includes("1 pending log"));
      assert.equal((log2.json?.result?.structuredContent as { duplicate: boolean }).duplicate, true);

      // Simulate Day 8 (7-day trial expired) -> paywall + checkout URL + app CTA!
      await h.db
        .update(quotaUsage)
        .set({ updatedAt: new Date(Date.now() - 8 * DAY_MS) })
        .where(eq(quotaUsage.key, "mcp:trial_start:u-trial"));

      const expiredPlan = await h.mcpCall(accessToken, "tools/call", {
        name: "get_21_day_plan",
        arguments: {},
      });
      const expData = expiredPlan.json?.result?.structuredContent as {
        upgradeRequired: boolean;
        checkoutUrl?: string;
        ripeApp?: { androidUrl?: string };
        trial?: { expired: boolean };
      };
      assert.equal(expData.upgradeRequired, true);
      assert.equal(expData.checkoutUrl, "https://checkout.stripe.com/pay/cs_v2");
      assert.equal(expData.trial?.expired, true);
      assert.equal(expData.ripeApp?.androidUrl, "https://play.google.com/store/apps/details?id=com.ripe.app");

      assert.ok(h.events.some((e) => e.event === "mcp_onboarding_completed"));
      assert.ok(h.events.some((e) => e.event === "mcp_plan_generated"));
    } finally {
      await h.close();
    }
  });

  it("drives 3-turn onboarding with quickEstimate preview and OS-smart /open bridge", async () => {
    const h = await makeV2Harness();
    try {
      const { accessToken } = await h.createUserToken("u-steps", "AU");

      // Turn 1: goal, sex, age (step 1 of 3).
      const s1 = await h.mcpCall(accessToken, "tools/call", { name: "mcp_onboarding", arguments: {} });
      const d1 = s1.json?.result?.structuredContent as {
        onboarded: boolean;
        step: number;
        totalSteps: number;
        missingFields: string[];
      };
      assert.equal(d1.onboarded, false);
      assert.equal(d1.step, 1);
      assert.equal(d1.totalSteps, 3);
      assert.deepEqual(d1.missingFields, ["goal", "sex", "age"]);

      // Turn 2: height, weight, diet (step 2 of 3).
      const s2 = await h.mcpCall(accessToken, "tools/call", {
        name: "mcp_onboarding",
        arguments: { goal: "lose", sex: "female", age: 28 },
      });
      const d2 = s2.json?.result?.structuredContent as { step: number; missingFields: string[] };
      assert.equal(d2.step, 2);
      assert.deepEqual(d2.missingFields, ["heightCm", "weightKg", "dietaryPreference"]);

      // Turn 3: returns quickEstimate + AU-specific budget quick replies!
      const s3 = await h.mcpCall(accessToken, "tools/call", {
        name: "mcp_onboarding",
        arguments: { heightCm: 165, weightKg: 62, dietaryPreference: "vegetarian" },
      });
      const d3 = s3.json?.result?.structuredContent as {
        step: number;
        quickEstimate?: { calories: number; proteinG: number };
        quickReplies: string[];
      };
      assert.equal(d3.step, 3);
      assert.ok((d3.quickEstimate?.calories ?? 0) >= 1200);
      assert.ok((d3.quickEstimate?.proteinG ?? 0) >= 50);
      assert.ok(d3.quickReplies.every((r) => r.startsWith("A$")));

      // iOS /open/plan shows Smart App Banner + App Store primary CTA + tracks view.
      const iosRes = await h.app.request("/open/plan?src=chatgpt", {
        headers: { "User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)" },
      });
      assert.equal(iosRes.status, 200);
      const iosHtml = await iosRes.text();
      assert.ok(iosHtml.includes('name="apple-itunes-app" content="app-id=1234567890"'));
      assert.ok(iosHtml.includes("Download on the App Store"));
      assert.ok(iosHtml.includes("/open/go?target=ios&amp;section=plan&amp;src=chatgpt"));

      // Desktop /open/plan shows copy link button + both stores.
      const desktopRes = await h.app.request("/open/plan?src=gemini", {
        headers: { "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)" },
      });
      assert.equal(desktopRes.status, 200);
      const desktopHtml = await desktopRes.text();
      assert.ok(desktopHtml.includes("Copy link for your phone"));
      assert.ok(desktopHtml.includes("Download for iOS"));
      assert.ok(desktopHtml.includes("Download for Android"));

      // Safe redirect tracking via /open/go.
      const goIos = await h.app.request("/open/go?target=ios&section=plan&src=chatgpt", { redirect: "manual" });
      assert.equal(goIos.status, 302);
      assert.equal(goIos.headers.get("location"), "https://apps.apple.com/app/ripe/id1234567890");

      const goDeep = await h.app.request("/open/go?target=deep_link&section=plan&src=chatgpt", { redirect: "manual" });
      assert.equal(goDeep.status, 302);
      assert.equal(goDeep.headers.get("location"), "ripe://plan");

      const goBad = await h.app.request("/open/go?target=evil&section=plan", { redirect: "manual" });
      assert.equal(goBad.status, 400);

      assert.ok(h.events.some((e) => e.event === "mcp_onboarding_started"));
      assert.ok(h.events.some((e) => e.event === "mcp_open_page_viewed" && e.properties?.device === "ios"));
      assert.ok(h.events.some((e) => e.event === "mcp_store_clicked" && e.properties?.platform === "ios"));
    } finally {
      await h.close();
    }
  });
});

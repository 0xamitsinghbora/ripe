import assert from "node:assert/strict";
import path from "node:path";
import { describe, test } from "node:test";
import { createApp } from "../src/app";
import { createAuth } from "../src/auth/auth";
import loadFoodStore from "../src/food/fdc/loadStore";
import { loadIndiaStore } from "../src/food/india/indiaStore";
import { createLookupCache } from "../src/services/cache";
import { setEveryonePro } from "../src/services/entitlements";
import { createFoodService } from "../src/services/foods";
import { createPhotoStore } from "../src/services/photos";
import { fakeAi, openTestDb } from "./helpers";

const foodDb = loadFoodStore(path.join(import.meta.dirname, "..", "data", "food"));
const indiaDb = loadIndiaStore(path.join(import.meta.dirname, "..", "data", "food"));

async function makeStage1Server(options: {
  authRequired?: boolean;
  rcSecret?: string;
  google?: { clientId: string; clientSecret: string };
  appleOAuth?: boolean;
} = {}) {
  const { db, close } = await openTestDb();
  const { store } = await foodDb;
  const india = await indiaDb;
  const otps: { email: string; otp: string }[] = [];
  const authSecret = "stage1-test-secret-with-at-least-32-chars";
  const auth = createAuth({
    db,
    secret: authSecret,
    baseURL: "http://localhost:8000",
    onLocalOtp: (email, otp) => otps.push({ email, otp }),
    apple: { clientId: "com.ripe.app", appBundleIdentifier: "com.ripe.app" },
    google: options.google,
  });
  const ai = fakeAi([
    { answer: "Eat 30g protein." },
    { answer: "Keep up hydration." },
    { answer: "Rest well." },
    { answer: "Extra paid answer." },
  ]);
  const cache = createLookupCache(db);
  const app = createApp({
    db,
    ai,
    auth,
    authRequired: options.authRequired ?? true,
    authSecret,
    authProviders: {
      appleOAuth: Boolean(options.appleOAuth),
      googleOAuth: Boolean(options.google),
      appleNativeBundleId: "com.ripe.app",
    },
    webhookSecrets: { revenuecat: options.rcSecret ?? "rc-test-secret" },
    foods: createFoodService({ store, india, ai, cache }),
    cache,
    photos: createPhotoStore({ db }),
  });

  async function call(method: string, url: string, body?: unknown, headers: Record<string, string> = {}) {
    const h: Record<string, string> = { ...headers };
    if (body !== undefined) h["Content-Type"] = "application/json";
    const res = await app.request(url, {
      method,
      headers: h,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    return {
      status: res.status,
      json: text ? JSON.parse(text) : null,
      headers: res.headers,
    };
  }

  async function signInWithOtp(email: string, region = "US") {
    const send = await call("POST", "/api/auth/email-otp/send-verification-otp", {
      email,
      type: "sign-in",
    });
    assert.equal(send.status, 200, JSON.stringify(send.json));
    const latest = otps.filter((o) => o.email === email).at(-1);
    assert.ok(latest?.otp, "OTP should have been generated");

    const verify = await call("POST", "/api/auth/sign-in/email-otp", {
      email,
      otp: latest.otp,
    });
    assert.equal(verify.status, 200, JSON.stringify(verify.json));
    const token = verify.json?.token as string;
    assert.ok(token, "Bearer token should be returned");

    if (region !== "IN") {
      await call("POST", "/api/auth/update-user", { region }, { Authorization: `Bearer ${token}` });
    }
    return { token, userId: verify.json.user.id as string };
  }

  return { call, signInWithOtp, close };
}

describe("Stage 1 auth, quotas, billing webhooks, and cloud sync", () => {
  test("EVERYONE_PRO gives a new account the paid limits, and real plans return when it's off", async () => {
    const server = await makeStage1Server({ authRequired: true });
    const { token } = await server.signInWithOtp("everyone@example.com", "US");
    const me = async () => (await server.call("GET", "/v1/me", undefined, { Authorization: `Bearer ${token}` })).json;
    setEveryonePro(true);
    try {
      const pro = await me();
      assert.equal(pro.entitlement.isPaid, true);
      assert.equal(pro.entitlement.source, "promo");
      assert.equal(pro.quota.tier, "paid");
      assert.equal(pro.quota.limit, 10);
    } finally {
      setEveryonePro(false);
    }
    const free = await me();
    assert.equal(free.entitlement.isPaid, false);
    assert.equal(free.quota.tier, "tier1_free");
    await server.close();
  });

  test("OTP sign-in, Tier-1 3-scan limit, RevenueCat upgrade, and cloud sync", async () => {
    const server = await makeStage1Server({ authRequired: true, rcSecret: "rc-secret-123" });

    // Unauthenticated call is blocked when AUTH_REQUIRED=true.
    const unauth = await server.call("GET", "/v1/me");
    assert.equal(unauth.status, 401);

    const { token, userId } = await server.signInWithOtp("alice@example.com", "US");
    const authHeader = { Authorization: `Bearer ${token}` };

    const me = await server.call("GET", "/v1/me", undefined, authHeader);
    assert.equal(me.status, 200);
    assert.equal(me.json.user.email, "alice@example.com");
    assert.equal(me.json.entitlement.isPaid, false);
    assert.equal(me.json.quota.tier, "tier1_free");
    assert.equal(me.json.quota.limit, 3);

    // 3 free AI calls succeed; 4th is blocked with 403.
    const coachBody = {
      question: "What should I eat?",
      history: [],
      persona: { name: "Kabir", title: "Guru" },
      context: {
        now: { time: "15:30", weekday: "Sunday" },
        profile: { sex: "female" },
        today: { logged: [] },
      },
    };
    for (let i = 0; i < 3; i++) {
      const r = await server.call("POST", "/v1/coach/ask", coachBody, authHeader);
      assert.equal(r.status, 200, `scan ${i + 1} failed: ${JSON.stringify(r.json)}`);
    }
    const fourth = await server.call("POST", "/v1/coach/ask", coachBody, authHeader);
    assert.equal(fourth.status, 403);

    // RevenueCat webhook grants paid entitlement and unlocks 10/day quota.
    const hook = await server.call(
      "POST",
      "/v1/webhooks/revenuecat",
      {
        event: {
          id: "evt_1",
          type: "INITIAL_PURCHASE",
          app_user_id: userId,
          product_id: "healthos_pro_annual_14dtrial_v1",
          expiration_at_ms: Date.now() + 86_400_000,
        },
      },
      { Authorization: "Bearer rc-secret-123" },
    );
    assert.equal(hook.status, 200);

    const paidMe = await server.call("GET", "/v1/me", undefined, authHeader);
    assert.equal(paidMe.json.entitlement.isPaid, true);
    assert.equal(paidMe.json.quota.tier, "paid");
    assert.equal(paidMe.json.quota.limit, 10);

    const fourthAfterUpgrade = await server.call("POST", "/v1/coach/ask", coachBody, authHeader);
    assert.equal(fourthAfterUpgrade.status, 200);

    // Cloud sync round-trip preserves user profile and logs.
    const putSync = await server.call(
      "PUT",
      "/v1/sync/state",
      {
        profile: { targets: { calories: 2200, protein: 160, carbs: 220, fat: 70 }, hasCompletedOnboarding: true },
        mealLogs: [{ id: "m1", name: "Oats" }],
        schemaVersion: 1,
      },
      authHeader,
    );
    assert.equal(putSync.status, 200);
    const getSync = await server.call("GET", "/v1/sync/state", undefined, authHeader);
    assert.equal(getSync.status, 200);
    assert.equal(getSync.json.profile.targets.calories, 2200);
    assert.equal(getSync.json.mealLogs.length, 1);

    await server.close();
  });

  test("auth providers discovery, OAuth start/handoff/exchange, authRequired gating, and DELETE /v1/me", async () => {
    const server = await makeStage1Server({
      authRequired: true,
      google: { clientId: "google-cid", clientSecret: "google-csec" },
    });

    try {
      const providersRes = await server.call("GET", "/v1/auth/providers");
      assert.equal(providersRes.status, 200);
      assert.deepEqual(providersRes.json, {
        emailOtp: true,
        apple: false,
        google: true,
        appleNativeBundleId: "com.ripe.app",
      });

      // Unauthenticated AI / protected routes return 401 when AUTH_REQUIRED=true.
      for (const [method, url, body] of [
        ["POST", "/v1/analyze/text", { description: "2 eggs" }],
        ["POST", "/v1/recipes/craving", { prompt: "paneer bowl" }],
        ["POST", "/v1/plans/prep/batch", { meals: [{ name: "Dal", days: 2, foods: [{ name: "dal", grams: 100 }] }], dietaryPreference: "veg", allergies: [] }],
        ["POST", "/v1/foods/requests", { name: "Millet dosa" }],
        ["POST", "/v1/foods/reports", { food: { source: "indb", id: "1", name: "Roti" }, issue: "wrong_macros" }],
        ["POST", "/v1/recipes/rate", { recipeId: "r_1", rating: 5 }],
        ["GET", "/v1/photos/00000000-0000-0000-0000-000000000000"],
      ] as const) {
        const res = await server.call(method, url, body);
        assert.equal(res.status, 401, `${method} ${url} should require auth`);
      }

      // OAuth start redirects to Google with state cookie and safe callbackURL.
      const startRes = await server.call(
        "GET",
        "/v1/auth/oauth/start?provider=google&redirect_uri=ripe%3A%2F%2Fauth%2Fcallback",
      );
      assert.equal(startRes.status, 302);
      const location = startRes.headers.get("location") ?? "";
      assert.ok(location.startsWith("https://accounts.google.com/o/oauth2/v2/auth"), location);
      assert.ok((startRes.headers.get("set-cookie") ?? "").includes("better-auth."));

      // Untrusted redirect_uri is replaced with ripe://auth/callback.
      const evilStart = await server.call(
        "GET",
        "/v1/auth/oauth/start?provider=apple&redirect_uri=https%3A%2F%2Fevil.example%2Fsteal",
      );
      assert.equal(evilStart.status, 302);
      assert.ok((evilStart.headers.get("location") ?? "").startsWith("ripe://auth/callback?error="));

      // OAuth complete with valid session mints a single-use code that exchanges for token + user.
      const { token } = await server.signInWithOtp("oauth-handoff@example.com", "US");
      const completeRes = await server.call(
        "GET",
        "/v1/auth/oauth/complete?redirect_uri=ripe%3A%2F%2Fauth%2Fcallback",
        undefined,
        { Authorization: `Bearer ${token}` },
      );
      assert.equal(completeRes.status, 302);
      const callbackLoc = completeRes.headers.get("location") ?? "";
      assert.ok(callbackLoc.startsWith("ripe://auth/callback?code="), callbackLoc);
      const code = new URL(callbackLoc).searchParams.get("code");
      assert.ok(code);

      const exchange = await server.call("POST", "/v1/auth/oauth/exchange", { code });
      assert.equal(exchange.status, 200);
      assert.equal(exchange.json.token, token);
      assert.equal(exchange.json.user.email, "oauth-handoff@example.com");

      // Code is single-use.
      const reuse = await server.call("POST", "/v1/auth/oauth/exchange", { code });
      assert.equal(reuse.status, 401);

      // DELETE /v1/me deletes user + cascades session + revokes bearer token.
      const del = await server.call("DELETE", "/v1/me", undefined, {
        Authorization: `Bearer ${token}`,
      });
      assert.equal(del.status, 200);
      assert.deepEqual(del.json, { deleted: true });

      const afterDelete = await server.call("GET", "/v1/me", undefined, {
        Authorization: `Bearer ${token}`,
      });
      assert.equal(afterDelete.status, 401);

      // Quota tombstone prevents delete-and-re-register from resetting 3 lifetime free scans.
      const abuser = await server.signInWithOtp("tombstone@example.com", "US");
      const abuserHeader = { Authorization: `Bearer ${abuser.token}` };
      const coachBody = {
        question: "What should I eat?",
        history: [],
        persona: { name: "Kabir", title: "Guru" },
        context: {
          now: { time: "15:30", weekday: "Sunday" },
          profile: { sex: "male" },
          today: { logged: [] },
        },
      };
      assert.equal((await server.call("POST", "/v1/coach/ask", coachBody, abuserHeader)).status, 200);
      assert.equal((await server.call("POST", "/v1/coach/ask", coachBody, abuserHeader)).status, 200);

      assert.equal((await server.call("DELETE", "/v1/me", undefined, abuserHeader)).status, 200);

      const reregistered = await server.signInWithOtp("tombstone@example.com", "US");
      const reregHeader = { Authorization: `Bearer ${reregistered.token}` };
      const reregMe = await server.call("GET", "/v1/me", undefined, reregHeader);
      assert.equal(reregMe.status, 200);
      assert.equal(reregMe.json.quota.used, 2);
      assert.equal(reregMe.json.quota.remaining, 1);
      assert.deepEqual(reregMe.json.linkedProviders, ["email"]);

      assert.equal((await server.call("POST", "/v1/coach/ask", coachBody, reregHeader)).status, 200);
      assert.equal((await server.call("POST", "/v1/coach/ask", coachBody, reregHeader)).status, 403);

      // Link ticket mints a single-use OAuth link redirect for an authenticated user.
      const ticketRes = await server.call(
        "POST",
        "/v1/auth/oauth/link-ticket",
        { provider: "google" },
        reregHeader,
      );
      assert.equal(ticketRes.status, 200);
      assert.ok(ticketRes.json.ticket);
      const linkStart = await server.call(
        "GET",
        `/v1/auth/oauth/start?provider=google&link_ticket=${encodeURIComponent(ticketRes.json.ticket)}&redirect_uri=ripe%3A%2F%2Fauth%2Fcallback`,
      );
      assert.equal(linkStart.status, 302);
      assert.ok((linkStart.headers.get("location") ?? "").startsWith("https://accounts.google.com/o/oauth2/v2/auth"));

      // Link completion requires a valid pending ticket and a verified linked account row.
      const unverifiedLinkComplete = await server.call(
        "GET",
        "/v1/auth/oauth/complete?mode=link&redirect_uri=ripe%3A%2F%2Fauth%2Fcallback",
      );
      assert.equal(unverifiedLinkComplete.status, 302);
      assert.equal(
        unverifiedLinkComplete.headers.get("location"),
        "ripe://auth/callback?error=Could%20not%20confirm%20account%20link",
      );

      // Revoking other sessions keeps the current session active.
      const secondSignIn = await server.signInWithOtp("tombstone@example.com", "US");
      const revokeRes = await server.call(
        "POST",
        "/v1/auth/sessions/revoke-others",
        undefined,
        { Authorization: `Bearer ${secondSignIn.token}` },
      );
      assert.equal(revokeRes.status, 200);
      assert.equal(revokeRes.json.revokedCount, 1);
      assert.equal((await server.call("GET", "/v1/me", undefined, reregHeader)).status, 401);
      assert.equal(
        (await server.call("GET", "/v1/me", undefined, { Authorization: `Bearer ${secondSignIn.token}` })).status,
        200,
      );

      const linkErr = await server.call(
        "GET",
        "/v1/auth/oauth/complete?mode=link&error=access_denied&redirect_uri=ripe%3A%2F%2Fauth%2Fcallback",
      );
      assert.equal(linkErr.status, 302);
      assert.equal(linkErr.headers.get("location"), "ripe://auth/callback?error=access_denied");

      // OTP send is rate-limited per email (5/hour).
      for (let i = 0; i < 5; i++) {
        const otpRes = await server.call("POST", "/api/auth/email-otp/send-verification-otp", {
          email: "ratelimit@example.com",
          type: "sign-in",
        });
        assert.equal(otpRes.status, 200, `OTP ${i + 1} should pass`);
      }
      const blockedOtp = await server.call("POST", "/api/auth/email-otp/send-verification-otp", {
        email: "ratelimit@example.com",
        type: "sign-in",
      });
      assert.equal(blockedOtp.status, 429);
    } finally {
      await server.close();
    }
  });
});

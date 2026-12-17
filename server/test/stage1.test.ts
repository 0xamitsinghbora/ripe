import assert from "node:assert/strict";
import path from "node:path";
import { describe, test } from "node:test";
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

async function makeStage1Server(options: { authRequired?: boolean; rcSecret?: string } = {}) {
  const { db, close } = await openTestDb();
  const { store } = await foodDb;
  const india = await indiaDb;
  const otps: { email: string; otp: string }[] = [];
  const auth = createAuth({
    db,
    secret: "stage1-test-secret-with-at-least-32-chars",
    baseURL: "http://localhost:8000",
    onLocalOtp: (email, otp) => otps.push({ email, otp }),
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
});

import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { createApp } from "../src/app";
import type { RipeAuth } from "../src/auth/auth";
import type { Ai } from "../src/ai/model";
import type { Db } from "../src/db/client";
import type { LookupCache } from "../src/services/cache";
import type { FoodService } from "../src/services/foods";
import type { PhotoStore } from "../src/services/photos";
import type { Profile, ProfileData } from "../../shared/domain";
import buildNutritionInputs from "../../shared/nutrition/buildNutritionInputs";
import computeNutritionTargets from "../../shared/nutrition/computeNutritionTargets";

function memoryCache(): LookupCache {
  const store = new Map<string, unknown>();
  return {
    get<T>(key: string) {
      return Promise.resolve((store.get(key) as T | undefined) ?? null);
    },
    set(key: string, value: unknown) {
      store.set(key, value);
      return Promise.resolve();
    },
  };
}

function makeTestApp(ai: Ai = { json: () => Promise.reject(new Error("offline")) }) {
  const db = new Proxy(
    { insert: () => ({ values: () => Promise.resolve() }) },
    {},
  ) as unknown as Db;
  const auth = {
    api: { getSession: () => Promise.resolve(null) },
    handler: () => new Response("Not found", { status: 404 }),
  } as unknown as RipeAuth;
  return createApp({
    db,
    auth,
    ai,
    foods: { resolveCatalogFood: () => null } as unknown as FoodService,
    photos: {} as PhotoStore,
    cache: memoryCache(),
  });
}

const DAY = 24 * 60 * 60 * 1000;

describe("server moat endpoints", () => {
  test("POST /v1/workouts/progression computes double progression & deload on server", async () => {
    const app = makeTestApp();
    const now = Date.now();
    const res = await app.request("/v1/workouts/progression", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mesocycleWeek: 2,
        nowMs: now,
        exercises: [
          {
            key: "barbell bench press::8-10",
            compound: true,
            primary: ["chest"],
            targetRepRange: "8-10",
            sessions: [
              {
                dateMs: now - 4 * DAY,
                sets: [
                  { weightKg: 80, reps: 10, rpe: 8, completed: true },
                  { weightKg: 80, reps: 10, rpe: 8, completed: true },
                ],
              },
              {
                dateMs: now - DAY,
                sets: [
                  { weightKg: 80, reps: 10, rpe: 8, completed: true },
                  { weightKg: 80, reps: 10, rpe: 8.5, completed: true },
                ],
              },
            ],
          },
        ],
        recentSessions: [],
      }),
    });
    assert.equal(res.status, 200);
    const json = (await res.json()) as {
      targets: Partial<Record<string, { action: string; nextTargetWeightKg: number; nextTargetReps: number }>>;
      deload: { deloadRecommended: boolean; setScale: number };
    };
    assert.equal(json.deload.deloadRecommended, false);
    assert.equal(json.deload.setScale, 1);
    const bench = json.targets["barbell bench press::8-10"];
    assert.ok(bench);
    assert.equal(bench.action, "increase_weight");
    assert.equal(bench.nextTargetWeightKg, 82.5);
    assert.equal(bench.nextTargetReps, 8);
  });

  test("POST /v1/workouts/progression matches dumbbell increments and adds reps on very light isolations", async () => {
    const app = makeTestApp();
    const now = Date.now();
    const res = await app.request("/v1/workouts/progression", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mesocycleWeek: 2,
        unit: "kg",
        nowMs: now,
        exercises: [
          {
            key: "dumbbell lateral raise::12-15",
            compound: false,
            primary: ["shoulders"],
            equipment: "dumbbell",
            targetRepRange: "12-15",
            sessions: [
              { dateMs: now - 4 * DAY, sets: [{ weightKg: 2, reps: 15, rpe: 8, completed: true }] },
              { dateMs: now - DAY, sets: [{ weightKg: 2, reps: 15, rpe: 8, completed: true }] },
            ],
          },
          {
            key: "dumbbell lateral raise::10-12",
            compound: false,
            primary: ["shoulders"],
            equipment: "dumbbell",
            targetRepRange: "10-12",
            sessions: [
              { dateMs: now - 4 * DAY, sets: [{ weightKg: 6, reps: 12, rpe: 8, completed: true }] },
              { dateMs: now - DAY, sets: [{ weightKg: 6, reps: 12, rpe: 8, completed: true }] },
            ],
          },
        ],
        recentSessions: [],
      }),
    });
    assert.equal(res.status, 200);
    const json = (await res.json()) as {
      targets: Partial<Record<string, { action: string; nextTargetWeightKg: number; nextTargetReps: number }>>;
    };
    const light = json.targets["dumbbell lateral raise::12-15"];
    assert.ok(light);
    assert.equal(light.action, "increase_reps");
    assert.equal(light.nextTargetWeightKg, 2);
    assert.equal(light.nextTargetReps, 17);
    const mid = json.targets["dumbbell lateral raise::10-12"];
    assert.ok(mid);
    assert.equal(mid.action, "increase_weight");
    assert.equal(mid.nextTargetWeightKg, 7);
    assert.equal(mid.nextTargetReps, 10);
  });

  test("POST /v1/workouts/progression ignores warmup sets in double progression and deload", async () => {
    const app = makeTestApp();
    const now = Date.now();
    const res = await app.request("/v1/workouts/progression", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mesocycleWeek: 2,
        nowMs: now,
        exercises: [
          {
            key: "barbell bench press::8-12",
            compound: true,
            primary: ["chest"],
            targetRepRange: "8-12",
            sessions: [
              {
                dateMs: now - 4 * DAY,
                sets: [
                  { weightKg: 20, reps: 5, rpe: 5, completed: true, type: "warmup" },
                  { weightKg: 20, reps: 5, rpe: 5, completed: true, type: "warmup" },
                  { weightKg: 50, reps: 12, rpe: 8, completed: true, type: "working" },
                  { weightKg: 50, reps: 12, rpe: 8, completed: true, type: "working" },
                ],
              },
              {
                dateMs: now - DAY,
                sets: [
                  { weightKg: 20, reps: 5, rpe: 5, completed: true, type: "warmup" },
                  { weightKg: 20, reps: 5, rpe: 5, completed: true, type: "warmup" },
                  { weightKg: 50, reps: 12, rpe: 8, completed: true, type: "working" },
                  { weightKg: 50, reps: 12, rpe: 8, completed: true, type: "working" },
                ],
              },
            ],
          },
        ],
        recentSessions: [],
      }),
    });
    assert.equal(res.status, 200);
    const json = (await res.json()) as {
      targets: Partial<Record<string, { action: string; nextTargetWeightKg: number; nextTargetReps: number }>>;
    };
    const bench = json.targets["barbell bench press::8-12"];
    assert.ok(bench);
    assert.equal(bench.action, "increase_weight");
    assert.equal(bench.nextTargetWeightKg, 52.5);
    assert.equal(bench.nextTargetReps, 8);
  });

  test("POST /v1/workouts/progression progresses bodyweight lifts by reps, not external kg", async () => {
    const app = makeTestApp();
    const now = Date.now();
    const res = await app.request("/v1/workouts/progression", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mesocycleWeek: 2,
        nowMs: now,
        exercises: [
          {
            key: "push-ups::8-12",
            compound: true,
            primary: ["chest"],
            targetRepRange: "8-12",
            sessions: [
              { dateMs: now - 4 * DAY, sets: [{ weightKg: 0, reps: 12, completed: true }] },
              { dateMs: now - DAY, sets: [{ weightKg: 0, reps: 12, completed: true }] },
            ],
          },
          {
            key: "bodyweight squat::10-12",
            compound: true,
            primary: ["quads"],
            targetRepRange: "10-12",
            sessions: [
              { dateMs: now - 4 * DAY, sets: [{ weightKg: 0, reps: 6, completed: true }, { weightKg: 0, reps: 6, completed: true }] },
              { dateMs: now - DAY, sets: [{ weightKg: 0, reps: 6, completed: true }, { weightKg: 0, reps: 6, completed: true }] },
            ],
          },
        ],
        recentSessions: [],
      }),
    });
    assert.equal(res.status, 200);
    const json = (await res.json()) as {
      targets: Partial<Record<string, { action: string; nextTargetWeightKg: number; nextTargetReps: number; deltaKg: number }>>;
    };
    const pushups = json.targets["push-ups::8-12"];
    assert.ok(pushups);
    assert.equal(pushups.action, "increase_reps");
    assert.equal(pushups.nextTargetWeightKg, 0);
    assert.equal(pushups.deltaKg, 0);
    assert.equal(pushups.nextTargetReps, 14);
    const squat = json.targets["bodyweight squat::10-12"];
    assert.ok(squat);
    assert.equal(squat.action, "hold");
    assert.equal(squat.nextTargetWeightKg, 0);
  });

  test("POST /v1/workouts/progression excludes isolation/unknown lifts from fatigue deload and includes week 6", async () => {
    const app = makeTestApp();
    const now = Date.now();
    const isoRes = await app.request("/v1/workouts/progression", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mesocycleWeek: 2,
        nowMs: now,
        exercises: [],
        recentSessions: [
          {
            dateMs: now - 3 * DAY,
            exercises: [
              { exerciseName: "Lateral raise", sets: [{ weightKg: 8, reps: 12, rpe: 9.5, completed: true }] },
              { exerciseName: "Bicep curl", primaryCompound: false, sets: [{ weightKg: 10, reps: 12, rpe: 9.5, completed: true }] },
              { exerciseName: "Calf raise", sets: [{ weightKg: 20, reps: 15, rpe: 9.5, completed: true }] },
            ],
          },
          {
            dateMs: now - DAY,
            exercises: [
              { exerciseName: "Lateral raise", sets: [{ weightKg: 8, reps: 12, rpe: 9.5, completed: true }] },
              { exerciseName: "Bicep curl", primaryCompound: false, sets: [{ weightKg: 10, reps: 12, rpe: 9.5, completed: true }] },
              { exerciseName: "Calf raise", sets: [{ weightKg: 20, reps: 15, rpe: 9.5, completed: true }] },
            ],
          },
        ],
      }),
    });
    assert.equal(isoRes.status, 200);
    const isoJson = (await isoRes.json()) as { deload: { deloadRecommended: boolean; stagnantPrimaryLifts: number } };
    assert.equal(isoJson.deload.deloadRecommended, false);
    assert.equal(isoJson.deload.stagnantPrimaryLifts, 0);

    const w6Res = await app.request("/v1/workouts/progression", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mesocycleWeek: 6, nowMs: now, exercises: [], recentSessions: [] }),
    });
    assert.equal(w6Res.status, 200);
    const w6Json = (await w6Res.json()) as { deload: { deloadRecommended: boolean } };
    assert.equal(w6Json.deload.deloadRecommended, true);
  });

  test("POST /v1/products/check evaluates Nutri-Score verdict and skips AI when includeAiSwaps is false", async () => {
    let aiCalls = 0;
    const app = makeTestApp({
      json() {
        aiCalls++;
        return Promise.resolve({ swaps: [{ name: "Unsalted makhana", why: "Lower sugar and fat." }] });
      },
    });
    const cola = {
      name: "Cola",
      liquid: true,
      per100g: { kcal: 44, protein: 0, carbs: 11, fat: 0, sugar: 11 },
    };

    const detRes = await app.request("/v1/products/check", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ product: cola, profile: {}, includeAiSwaps: false }),
    });
    assert.equal(detRes.status, 200);
    const detJson = (await detRes.json()) as {
      verdict: { level: string; concerns: string[] };
      swaps: { name: string }[];
      generatedByModel: boolean;
    };
    assert.equal(aiCalls, 0);
    assert.equal(detJson.generatedByModel, false);
    assert.ok(detJson.verdict.concerns.includes("sugar"));
    assert.ok(detJson.swaps.length > 0);

    const aiRes = await app.request("/v1/products/check", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ product: cola, profile: {}, includeAiSwaps: true }),
    });
    assert.equal(aiRes.status, 200);
    const aiJson = (await aiRes.json()) as { swaps: { name: string }[]; generatedByModel: boolean };
    assert.equal(aiCalls, 1);
    assert.equal(aiJson.generatedByModel, true);
    assert.equal(aiJson.swaps[0]?.name, "Unsalted makhana");
  });

  test("POST /v1/plans/meal/feasibility checks budget vs protein feasibility on server", async () => {
    const app = makeTestApp();
    const res = await app.request("/v1/plans/meal/feasibility", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        locale: { countryCode: "IN", currencySymbol: "₹", isIndianRegion: true },
        dietaryPreference: "vegetarian",
        allergies: [],
        monthlyBudget: "₹1500",
        mealsPerDay: 3,
        targetCalories: 2200,
        targetMacros: { protein: 160, carbs: 240, fat: 65 },
      }),
    });
    assert.equal(res.status, 200);
    const json = (await res.json()) as { feasible: boolean; minimumDailyBudget: number };
    assert.equal(json.feasible, false);
    assert.ok(json.minimumDailyBudget > 0);
  });

  test("POST /v1/nutrition/recalibrate and /v1/body/recalibrate run adaptive TDEE & replanning on server", async () => {
    const app = makeTestApp();
    const now = new Date(2026, 5, 30, 9).getTime();
    const data: ProfileData = {
      measurementSystem: "metric",
      sex: "male",
      birthDate: new Date(1996, 0, 1).getTime(),
      activityLevel: "moderately_active",
      resistanceTrainingExperience: "beginner",
      height: 1.78,
      weight: 84,
      goal: "gain",
      targetWeight: 90,
      targetBodyFat: 15,
      goalBodyFat: 15,
      goalExtraMuscle: 1.4,
      weightChangeRate: 0.2,
      stepsDone: 1,
      asksLook: true,
      phaseStartedAt: now - 30 * DAY,
      phases: [{ plan: "gain", goal: "gain", targetWeight: 90, weeklyRateKg: 0.2, weeks: 30 }],
    };
    const profile: Profile = {
      data,
      targets: computeNutritionTargets(buildNutritionInputs(data)),
      hasCompletedOnboarding: true,
      planUpdatedAt: now - 10 * DAY,
    };

    const recalRes = await app.request("/v1/nutrition/recalibrate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        profile,
        weighIns: [
          { at: now - 4 * DAY, kg: 84 },
          { at: now - 2 * DAY, kg: 84 },
          { at: now, kg: 84 },
        ],
        meals: [],
        now,
      }),
    });
    assert.equal(recalRes.status, 200);
    const recalJson = (await recalRes.json()) as {
      calibrationLeft: number;
      askForWeight: boolean;
      wantsTape: boolean;
      trendWeight?: number;
      burn?: { kcal: number; isMeasured: boolean };
    };
    assert.equal(recalJson.askForWeight, false);
    assert.ok((recalJson.trendWeight ?? 0) > 80);
    assert.ok((recalJson.burn?.kcal ?? 0) > 1500);

    const bodyRes = await app.request("/v1/body/recalibrate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mode: "look",
        profile,
        data: { ...data, look: { key: "obese", weight: 84 } },
        now,
      }),
    });
    assert.equal(bodyRes.status, 200);
    const bodyJson = (await bodyRes.json()) as {
      data: ProfileData;
      notice?: { kind: string };
    };
    assert.equal(bodyJson.notice?.kind, "extended");
    assert.equal(bodyJson.data.goal, "lose");
    assert.equal(bodyJson.data.asksLook, undefined);
  });

  test("POST /v1/nutrition/recalibrate excludes water-day spikes from trendWeight so it matches planUpdate", async () => {
    const app = makeTestApp();
    const now = new Date(2026, 5, 30, 9).getTime();
    const data: ProfileData = {
      measurementSystem: "metric",
      sex: "female",
      birthDate: new Date(2000, 0, 1).getTime(),
      activityLevel: "lightly_active",
      resistanceTrainingExperience: "none",
      height: 1.52,
      weight: 62,
      targetWeight: 52,
      goal: "lose",
      weightChangeRate: 0.5,
      stepsDone: 1,
      phaseStartedAt: now - 25 * DAY,
      weighedAt: now - 25 * DAY,
    };
    const profile: Profile = {
      data,
      targets: computeNutritionTargets(buildNutritionInputs(data)),
      hasCompletedOnboarding: true,
      planUpdatedAt: now - 22 * DAY,
    };
    const weighIns = [
      { at: now - 21 * DAY, kg: 62.0 },
      { at: now - 14 * DAY, kg: 61.8 },
      { at: now - 7 * DAY, kg: 61.5 },
      { at: now - 4 * DAY, kg: 61.5 },
      { at: now - 2 * DAY, kg: 63.3, isWaterDay: true },
      { at: now - DAY, kg: 63.3, isWaterDay: true },
      { at: now, kg: 63.3, isWaterDay: true },
    ];
    const res = await app.request("/v1/nutrition/recalibrate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ profile, weighIns, meals: [], now, cycleWaterActive: true }),
    });
    assert.equal(res.status, 200);
    const json = (await res.json()) as { trendWeight?: number; planUpdate?: { notice: { weight?: number } } };
    assert.ok(json.trendWeight !== undefined);
    assert.ok(json.trendWeight < 62.0, `expected dry trend < 62.0, got ${json.trendWeight}`);
    if (json.planUpdate?.notice.weight !== undefined) {
      assert.equal(json.trendWeight, json.planUpdate.notice.weight);
    }
  });
});

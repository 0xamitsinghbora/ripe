import assert from "node:assert/strict";
import { test } from "node:test";
import { ApiRequestError } from "@/lib/api/errors";
import type { ProfileData } from "@/shared/domain";
import type { DietPlan } from "@/shared/plans";
import { plansOnDevice, resolveMealPlan } from "./deviceFallback";

void test("plans are made on the phone when the server can't be reached, not when it refuses (ticket 12)", () => {
  assert.equal(plansOnDevice(new ApiRequestError("offline", "no network"), undefined), true);
  assert.equal(plansOnDevice(new ApiRequestError("timeout", "slow"), undefined), true);
  assert.equal(plansOnDevice(new ApiRequestError("internal", "boom", 500), undefined), true);
  assert.equal(plansOnDevice(new ApiRequestError("bad_request", "nope", 400), undefined), false);
  assert.equal(plansOnDevice(new ApiRequestError("forbidden", "gated", 403), undefined), false);
  assert.equal(plansOnDevice(new Error("other"), undefined), false);
});

void test("a health answer that gets no plans gets none offline either", () => {
  const gated = { sex: "female", safety: ["pregnant"] } as unknown as ProfileData;
  assert.equal(plansOnDevice(new ApiRequestError("offline", "no network"), gated), false);
});

void test("falls back to on-device plan when server returns legacy single-day payload without days (ISS-075)", async () => {
  const legacyServerPlan = {
    id: "legacy-1",
    dietaryPreference: "vegetarian",
    meals: [{ name: "Poha", foods: [], totalCalories: 400 }],
  } as unknown as DietPlan;
  const localWeekPlan: DietPlan = {
    id: "local-1",
    days: [{ meals: [{ name: "Idli", foods: [], totalCalories: 400 }], totalCalories: 400, totalMacros: { protein: 12, fat: 8, carbs: 70 } }],
  };

  const resolved = await resolveMealPlan(undefined, () => Promise.resolve(legacyServerPlan), () => localWeekPlan);
  assert.equal(resolved.id, "local-1");
  assert.ok(resolved.days[0].meals.length > 0);
});

void test("refuses legacy-payload fallback when profile is health-gated (ISS-075)", async () => {
  const gated = { sex: "female", safety: ["pregnant"] } as unknown as ProfileData;
  const legacyServerPlan = { id: "legacy-1", meals: [] } as unknown as DietPlan;
  const localWeekPlan: DietPlan = { id: "local-1", days: [] };

  await assert.rejects(
    () => resolveMealPlan(gated, () => Promise.resolve(legacyServerPlan), () => localWeekPlan),
    (err: unknown) => err instanceof ApiRequestError && err.code === "forbidden"
  );
});

void test("prefers server plan when it has days, and rethrows 4xx rejections (ISS-075)", async () => {
  const serverPlan: DietPlan = {
    id: "server-1",
    days: [{ meals: [{ name: "Poha", foods: [], totalCalories: 400 }], totalCalories: 400, totalMacros: { protein: 12, fat: 8, carbs: 70 } }],
  };
  let localCalled = 0;
  const resolved = await resolveMealPlan(undefined, () => Promise.resolve(serverPlan), () => {
    localCalled += 1;
    return serverPlan;
  });
  assert.equal(resolved.id, "server-1");
  assert.equal(localCalled, 0);

  await assert.rejects(
    () => resolveMealPlan(undefined, () => Promise.reject(new ApiRequestError("bad_request", "bad", 400)), () => serverPlan),
    (err: unknown) => err instanceof ApiRequestError && err.code === "bad_request"
  );
});

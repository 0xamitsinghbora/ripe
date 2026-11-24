import assert from "node:assert/strict";
import { test } from "node:test";
import { updateFromLook, updateFromTape, wouldTapeHelp } from "@/lib/body/replan";
import type { Profile, ProfileData } from "@/lib/db/types";
import buildNutritionInputs from "./buildNutritionInputs";
import { getPlanUpdate, needsWeighIn } from "./checkIn";
import computeNutritionTargets, { computeEnergy } from "./computeNutritionTargets";

const DAY = 24 * 60 * 60 * 1000;
const now = new Date(2026, 5, 30).getTime();

const base: ProfileData = {
  measurementSystem: "metric",
  sex: "female",
  birthDate: new Date(1996, 0, 1).getTime(),
  activityLevel: "sedentary",
  resistanceTrainingExperience: "beginner",
  height: 1.62,
  weight: 80,
  goal: "maintain",
  targetWeight: 80,
  targetBodyFat: 24,
  weightChangeRate: 0,
  phaseStartedAt: now - 60 * DAY,
  phases: [],
};
const profileOf = (data: ProfileData): Profile => ({
  data,
  targets: computeNutritionTargets(buildNutritionInputs(data)),
  hasCompletedOnboarding: true,
});
const weighIns = Array.from({ length: 28 }, (_, i) => ({ at: now - i * DAY, kg: 75 + i * 0.1 }));

for (const safety of ["pregnant", "eating_disorder"] as const) {
  // Even with a fat-loss plan left over from before.
  const data: ProfileData = {
    ...base,
    safety,
    goal: "lose",
    weightChangeRate: 0.5,
    asksLook: true,
    phases: [{ plan: "lose", goal: "lose", targetWeight: 65, weeklyRateKg: 0.5, weeks: 40 }],
  };

  void test(`${safety}: calories are never cut`, () => {
    const { maintenance, target } = computeEnergy(buildNutritionInputs(data));
    assert.ok(target >= maintenance - 0.01);
    const factor = { value: 0.8, activityLevel: data.activityLevel };
    assert.equal(computeEnergy(buildNutritionInputs({ ...data, energyFactor: factor })).target, target);
  });

  void test(`${safety}: nothing changes by itself and nothing is asked`, () => {
    const profile = profileOf(data);
    assert.equal(getPlanUpdate({ profile, weighIns, intake: [], now }), undefined);
    assert.equal(needsWeighIn({ profile, weighIns: [], now }), false);
    const look = { key: "obese" as const, weight: 80 };
    assert.equal(wouldTapeHelp({ ...data, look: { key: "lean", weight: 80 } }), false);
    assert.equal(updateFromLook(profile, { ...data, look }, now).data.targetWeight, 80);
    const tape = { ...data, neck: 34, waist: 95, hip: 110, tapeWeight: 80 };
    assert.equal(updateFromTape(profile, tape, now).data.targetWeight, 80);
  });
}

void test("without either, the same body can have a deficit", () => {
  const data: ProfileData = { ...base, safety: "none", goal: "lose", weightChangeRate: 0.5 };
  const { maintenance, target } = computeEnergy(buildNutritionInputs(data));
  assert.ok(target < maintenance);
});

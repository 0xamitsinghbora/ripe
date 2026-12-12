import assert from "node:assert/strict";
import test from "node:test";
import type { Meal, Profile, ProfileData } from "@/lib/db/types";
import {
  adaptationState,
  rampedFiberBand,
  rampedFiberPer1000Kcal,
  rampedPrebioticMinG,
  rampProteinTarget,
} from "@/shared/plans/adaptation";
import { PREBIOTIC_MIN_G } from "@/shared/plans/nutrients";
import { getAdaptationStepUpdate, recentIntakeAverages } from "./adaptation";
import buildNutritionInputs from "./buildNutritionInputs";
import computeNutritionTargets, { computeNutritionTargetsDetail } from "./computeNutritionTargets";
import computeProteinTarget from "./computeProteinTarget";

const DAY = 24 * 60 * 60 * 1000;
const now = new Date(2026, 6, 1, 10, 0, 0).getTime();

const baseProfileData: ProfileData = {
  measurementSystem: "metric",
  sex: "male",
  birthDate: new Date(1996, 0, 1).getTime(),
  height: 1.75,
  weight: 85,
  activityLevel: "lightly_active",
  resistanceTrainingExperience: "none",
  goal: "lose",
  targetWeight: 76,
  weightChangeRate: 0.5,
  phases: [{ plan: "lose", goal: "lose", targetWeight: 76, weeklyRateKg: 0.5, weeks: 18 }],
};

void test("adaptationState steps across Weeks 1, 2, 3 and reaches full targets on Day 21+", () => {
  assert.deepEqual(adaptationState(undefined, now), { week: 4, day: 21, progress: 1, isRamping: false });
  assert.equal(adaptationState(now, now).week, 1);
  assert.equal(adaptationState(now - 6 * DAY, now).week, 1);
  assert.equal(adaptationState(now - 7 * DAY, now).week, 2);
  assert.equal(adaptationState(now - 14 * DAY, now).week, 3);
  const w4 = adaptationState(now - 21 * DAY, now);
  assert.equal(w4.week, 4);
  assert.equal(w4.progress, 1);
  assert.equal(w4.isRamping, false);
});

void test("protein ramps monotonically over 3 weeks while preserving daily calories", () => {
  const start = now;
  const w1 = computeNutritionTargetsDetail(buildNutritionInputs({ ...baseProfileData, adaptationStartedAt: start }, start));
  const w2 = computeNutritionTargetsDetail(buildNutritionInputs({ ...baseProfileData, adaptationStartedAt: start }, start + 7 * DAY));
  const w3 = computeNutritionTargetsDetail(buildNutritionInputs({ ...baseProfileData, adaptationStartedAt: start }, start + 14 * DAY));
  const w4 = computeNutritionTargetsDetail(buildNutritionInputs({ ...baseProfileData, adaptationStartedAt: start }, start + 21 * DAY));

  assert.equal(w1.proteinRamping, true);
  assert.equal(w2.proteinRamping, true);
  assert.equal(w3.proteinRamping, true);
  assert.equal(w4.proteinRamping, false);

  assert.ok(w1.targets.protein < w2.targets.protein);
  assert.ok(w2.targets.protein < w3.targets.protein);
  assert.ok(w3.targets.protein < w4.targets.protein);
  assert.equal(w4.targets.protein, w4.fullTargets.protein);
  assert.equal(w1.fullTargets.protein, w4.fullTargets.protein);

  // Total calories stay aligned across all ramp weeks; carbs absorb the shift.
  assert.ok(Math.abs(w1.targets.calories - w4.targets.calories) <= 6);
  assert.ok(w1.targets.carbs > w4.targets.carbs);
});

void test("fibre density and prebiotic targets ramp gently over 3 weeks", () => {
  const w1 = adaptationState(now, now);
  const w2 = adaptationState(now, now + 7 * DAY);
  const w3 = adaptationState(now, now + 14 * DAY);
  const w4 = adaptationState(now, now + 21 * DAY);

  assert.ok(rampedFiberPer1000Kcal(14, w1) < rampedFiberPer1000Kcal(14, w2));
  assert.ok(rampedFiberPer1000Kcal(14, w2) < rampedFiberPer1000Kcal(14, w3));
  assert.equal(rampedFiberPer1000Kcal(14, w4), 14);

  const b1 = rampedFiberBand(2000, 14, w1);
  const b4 = rampedFiberBand(2000, 14, w4);
  assert.ok(b1.min >= 18 && b1.min < b4.min);
  assert.equal(b4.min, 28);

  assert.ok(rampedPrebioticMinG(PREBIOTIC_MIN_G, w1) < rampedPrebioticMinG(PREBIOTIC_MIN_G, w2));
  assert.ok(rampedPrebioticMinG(PREBIOTIC_MIN_G, w2) < rampedPrebioticMinG(PREBIOTIC_MIN_G, w3));
  assert.equal(rampedPrebioticMinG(PREBIOTIC_MIN_G, w4), PREBIOTIC_MIN_G);
});

void test("kidney disease, sedentary maintenance, and already-adapted habits do not ramp downward", () => {
  const kidney = computeProteinTarget({
    sex: "male",
    age: 35,
    weight: 75,
    bodyFat: 18,
    activityLevel: "very_active",
    liftingExperience: "advanced",
    goal: "lose",
    kidneyDisease: true,
    adaptationStartedAt: now,
    adaptationNow: now,
  });
  assert.ok(kidney <= 0.8 * 75 + 0.1);

  const sedentaryMaint = rampProteinTarget({
    targetProteinG: 50,
    referenceWeightKg: 55,
    liftingExperience: "none",
    state: adaptationState(now, now),
  });
  assert.equal(sedentaryMaint.isRamping, false);
  assert.equal(sedentaryMaint.proteinG, 50);

  // Recent logged meals averaging 145 g protein raise the Week 1 starting floor.
  const meals: Meal[] = [1, 2, 3].map((d) => ({
    id: `m-${d}`,
    status: "done",
    createdAt: now - d * DAY,
    updatedAt: now - d * DAY,
    totalMacros: { calories: 2000, protein: 145, carbs: 200, fat: 65 },
    totalMicros: { score: 80, fiber: 30, sugar: 20, sodium: 1.5 },
  }));
  const recent = recentIntakeAverages(meals, now);
  assert.equal(recent.proteinG, 145);
  assert.equal(recent.fiberPer1000Kcal, 15);
});

void test("getAdaptationStepUpdate advances targets on Week 2+ and respects custom macroSplit", () => {
  const start = now;
  const w1Data: ProfileData = { ...baseProfileData, phaseStartedAt: start, adaptationStartedAt: start };
  const w1Targets = computeNutritionTargets(buildNutritionInputs(w1Data, start));
  const profile: Profile = {
    data: w1Data,
    targets: w1Targets,
    hasCompletedOnboarding: true,
  };

  assert.equal(getAdaptationStepUpdate({ profile, now: start + 2 * DAY }), undefined);

  const w2Step = getAdaptationStepUpdate({ profile, now: start + 7 * DAY });
  assert.ok(w2Step !== undefined);
  assert.equal(w2Step.week, 2);
  assert.ok(w2Step.targets.protein > w1Targets.protein);

  // User with explicit macroSplit keeps their custom ratios.
  const customProfile: Profile = { ...profile, macroSplit: { protein: 30, fat: 25 } };
  assert.equal(getAdaptationStepUpdate({ profile: customProfile, now: start + 7 * DAY }), undefined);
});

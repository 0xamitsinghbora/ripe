import { dayFloor } from "../../shared/nutrition/computeCalorieTarget";
import assert from "node:assert/strict";
import { test } from "node:test";
import { activeLifestyleConditions, hasLifestyleConditions, type Profile, type ProfileData } from "../../shared/domain";
import buildNutritionInputs from "../../shared/nutrition/buildNutritionInputs";
import { getPlanUpdate } from "../src/nutrition/checkIn";
import computeNutritionTargets, { computeEnergy } from "../../shared/nutrition/computeNutritionTargets";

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
const profileOf = (data: ProfileData, more: Partial<Profile> = {}): Profile => ({
  data,
  targets: computeNutritionTargets(buildNutritionInputs(data)),
  hasCompletedOnboarding: true,
  ...more,
});

void test("lifestyle-managed clinical borderline mode caps deficit <= 20% & waits >= 21d without blocking", () => {
  const in14: ProfileData = {
    ...base,
    sex: "female",
    height: 1.6,
    weight: 72,
    lifestyleConditions: ["pcos", "hypothyroidism"],
    goal: "lose",
    weightChangeRate: 1.0,
    phaseStartedAt: now - 16 * DAY,
  };
  assert.equal(hasLifestyleConditions(in14), true);
  assert.deepEqual(activeLifestyleConditions({ sex: "male", lifestyleConditions: ["pcos", "prediabetes"] }), ["prediabetes"]);

  // Deficit capped at <= 20% of maintenance even at rapid requested loss rate.
  const { maintenance, target } = computeEnergy(buildNutritionInputs(in14));
  const deficitRatio = (maintenance - target) / maintenance;
  assert.ok(deficitRatio > 0 && deficitRatio <= 0.205, `Deficit ratio was ${deficitRatio}`);

  // Day 16 holds steady (>= 21d cold-start & window for hormonal water variance).
  const plateauWeighIns = Array.from({ length: 28 }, (_, i) => ({ at: now - i * DAY, kg: 72 }));
  assert.equal(getPlanUpdate({ profile: profileOf(in14), weighIns: plateauWeighIns, intake: [], now }), undefined);

  // Day 24 (> 21d) allows check-in updates once logged weigh-ins & food logs cross threshold.
  const matureProfile = profileOf({ ...in14, phaseStartedAt: now - 25 * DAY }, { planUpdatedAt: now - DAY });
  const dayIntake = Array.from({ length: 24 }, (_, d) => ({
    day: new Date(now - (d + 1) * DAY).setHours(0, 0, 0, 0),
    kcal: maintenance,
  }));
  const updated = getPlanUpdate({
    profile: matureProfile,
    weighIns: plateauWeighIns.map((w, i) => ({ ...w, kg: 72 - (28 - i) * 0.05 })),
    intake: dayIntake,
    now,
  });
  assert.ok(updated !== undefined);
});

void test("Senior 60+ <= 300 kcal deficit cap & 0d Diet+Steps mode", () => {
  const senior: ProfileData = {
    ...base,
    sex: "male",
    birthDate: new Date(1962, 0, 1).getTime(),
    height: 1.7,
    weight: 74,
    goal: "lose",
    weightChangeRate: 1.0,
  };
  const { maintenance: sMaint, target: sTarget } = computeEnergy(buildNutritionInputs(senior));
  const seniorDelta = sMaint - sTarget;
  assert.ok(seniorDelta > 0 && seniorDelta <= 301, `Senior deficit ${seniorDelta} > 300 kcal`);

  const pgStudent: ProfileData = {
    ...base,
    sex: "female",
    birthDate: new Date(2005, 0, 1).getTime(),
    height: 1.58,
    weight: 61,
    activityLevel: "lightly_active",
    dailyMovement: "walking",
    weeklyWorkouts: "0",
    goal: "lose",
    weightChangeRate: 0.75,
  };
  const pgInputs = buildNutritionInputs(pgStudent);
  assert.equal(pgInputs.training, "none");
  assert.equal(pgInputs.buildsMuscle, false);
  const pgTargets = computeNutritionTargets(pgInputs);
  assert.ok(pgTargets.calories >= 1200, `Calories fell below female floor: ${pgTargets.calories}`);
});

void test("pregnant or breastfeeding: no deficit anywhere, whatever was saved before", () => {
  for (const maternity of ["pregnant", "breastfeeding"] as const) {
    const data: ProfileData = {
      ...base,
      sex: "female",
      height: 1.6,
      weight: 72,
      goal: "lose",
      weightChangeRate: 1,
      targetWeight: 60,
      phases: [{ plan: "lose", goal: "lose", targetWeight: 60, weeklyRateKg: 1, weeks: 12 }],
      phaseStartedAt: now - 60 * DAY,
      maternity,
    };
    const { maintenance, target } = computeEnergy(buildNutritionInputs(data));
    assert.ok(target >= maintenance - 1, `${target} under ${maintenance}`);
    // A low measured burn from before can't lower it either.
    const slow = computeEnergy(
      buildNutritionInputs({ ...data, energyFactor: { value: 0.8, activityLevel: data.activityLevel, dailyMovement: data.dailyMovement } }),
    );
    assert.equal(slow.target, target);

    const weighIns = Array.from({ length: 28 }, (_, i) => ({ at: now - i * DAY, kg: 74 }));
    assert.equal(getPlanUpdate({ profile: profileOf(data), weighIns, intake: [], now }), undefined);
    assert.equal(dayFloor(data, 2100), 2100);
    assert.equal(dayFloor({ sex: "male", maternity }, 2100), 1600);
  }
});

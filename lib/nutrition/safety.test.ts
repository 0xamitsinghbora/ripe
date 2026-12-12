import assert from "node:assert/strict";
import { test } from "node:test";
import { updateFromLook, updateFromTape, wouldTapeHelp } from "@/lib/body/replan";
import { activeLifestyleConditions, hasLifestyleConditions, hidesBodyNumbers, hidesTargets, hidesUpsells, isProtected, safetyGate } from "@/lib/body/safety";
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
const profileOf = (data: ProfileData, more: Partial<Profile> = {}): Profile => ({
  data,
  targets: computeNutritionTargets(buildNutritionInputs(data)),
  hasCompletedOnboarding: true,
  ...more,
});
const weighIns = Array.from({ length: 28 }, (_, i) => ({ at: now - i * DAY, kg: 75 + i * 0.1 }));

for (const safety of ["pregnant", "breastfeeding", "eating_disorder"] as const) {
  // Even with a fat-loss plan left over from before.
  const data: ProfileData = {
    ...base,
    safety: [safety],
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
  const data: ProfileData = { ...base, safety: [], goal: "lose", weightChangeRate: 0.5 };
  const { maintenance, target } = computeEnergy(buildNutritionInputs(data));
  assert.ok(target < maintenance);
});

void test("pregnancy and breastfeeding add ICMR's extra calories to maintenance", () => {
  const plain = computeEnergy(buildNutritionInputs({ ...base, safety: [] })).maintenance;
  const pregnant = computeEnergy(buildNutritionInputs({ ...base, safety: ["pregnant"] }));
  const feeding = computeEnergy(buildNutritionInputs({ ...base, safety: ["breastfeeding"] }));
  assert.equal(Math.round(pregnant.maintenance - plain), 350);
  assert.equal(Math.round(feeding.maintenance - plain), 600);
  assert.equal(pregnant.target, pregnant.maintenance);
  // Answered before switching to male: no extra.
  const male = { ...base, sex: "male" as const };
  assert.equal(
    computeEnergy(buildNutritionInputs({ ...male, safety: ["breastfeeding"] })).maintenance,
    computeEnergy(buildNutritionInputs({ ...male, safety: [] })).maintenance,
  );
});

void test("breastfeeding keeps calories steady like pregnancy", () => {
  const data: ProfileData = { ...base, safety: ["breastfeeding"], goal: "lose", weightChangeRate: 0.5 };
  const { maintenance, target } = computeEnergy(buildNutritionInputs(data));
  assert.ok(target >= maintenance - 0.01);
});

void test("safety gates: what each answer hides (ISS-021/022)", () => {
  const cases = [
    { safety: [], sex: "female", gate: undefined, targets: false, body: false, upsells: false },
    { safety: ["eating_disorder"], sex: "male", gate: "eating_disorder", targets: true, body: true, upsells: true },
    { safety: ["pregnant"], sex: "female", gate: "maternal", targets: true, body: false, upsells: true },
    { safety: ["breastfeeding"], sex: "female", gate: "maternal", targets: true, body: false, upsells: true },
    // Answered before switching to male: no gate.
    { safety: ["pregnant"], sex: "male", gate: undefined, targets: false, body: false, upsells: false },
    { safety: ["diabetes_medication"], sex: "male", gate: "medical", targets: true, body: false, upsells: false },
    { safety: ["kidney_disease"], sex: "female", gate: "medical", targets: true, body: false, upsells: false },
    { safety: ["medical_care"], sex: "male", gate: "medical", targets: true, body: false, upsells: false },
    // Several answers: the strictest gate wins (ISS-010).
    { safety: ["pregnant", "eating_disorder", "kidney_disease"], sex: "female", gate: "eating_disorder", targets: true, body: true, upsells: true },
    { safety: ["breastfeeding", "diabetes_medication"], sex: "female", gate: "maternal", targets: true, body: false, upsells: true },
    { safety: ["pregnant", "diabetes_medication"], sex: "male", gate: "medical", targets: true, body: false, upsells: false },
    { safety: ["kidney_disease", "diabetes_medication", "medical_care"], sex: "male", gate: "medical", targets: true, body: false, upsells: false },
  ] as const;
  for (const c of cases) {
    const data = { safety: [...c.safety], sex: c.sex };
    const name = `${c.safety.join("+") || "none"}/${c.sex}`;
    assert.equal(safetyGate(data), c.gate, name);
    assert.equal(hidesTargets(data), c.targets, `${name} targets`);
    assert.equal(hidesBodyNumbers(data), c.body, `${name} body`);
    assert.equal(hidesUpsells(data), c.upsells, `${name} upsells`);
    // The gate agrees with the steady-calories rule.
    assert.equal(hidesTargets(data), isProtected(data), `${name} protected`);
  }
  assert.equal(safetyGate(undefined), undefined);
  assert.equal(safetyGate({ safety: undefined }), undefined);
});

void test("kidney disease caps protein", () => {
  const data: ProfileData = { ...base, safety: ["kidney_disease"], activityLevel: "very_active" };
  const inputs = buildNutritionInputs(data);
  const { protein } = computeNutritionTargets(inputs);
  assert.ok(protein <= 0.8 * data.weight + 0.5);
});

void test("each condition's own rule holds under a stricter gate (ISS-010)", () => {
  // Pregnant with kidney disease: the baby's calories are added and protein is still capped.
  const data: ProfileData = { ...base, safety: ["pregnant", "kidney_disease"], activityLevel: "very_active" };
  const inputs = buildNutritionInputs(data);
  assert.equal(inputs.motherhood, "pregnant");
  assert.ok(computeNutritionTargets(inputs).protein <= 0.8 * data.weight + 0.5);
  // Breastfeeding while pregnant again gets breastfeeding's larger extra.
  assert.equal(buildNutritionInputs({ ...base, safety: ["pregnant", "breastfeeding"] }).motherhood, "breastfeeding");
  // An eating disorder on top still never cuts calories.
  const both: ProfileData = { ...data, safety: ["eating_disorder", "diabetes_medication"], goal: "lose", weightChangeRate: 0.5 };
  const { maintenance, target } = computeEnergy(buildNutritionInputs(both));
  assert.ok(target >= maintenance - 0.01);
});

void test("TC-X-10 (IN-14): lifestyle-managed clinical borderline mode caps deficit <= 20% & waits >= 21d without blocking", () => {
  const in14: ProfileData = {
    ...base,
    sex: "female",
    height: 1.6,
    weight: 72,
    safety: [],
    lifestyleConditions: ["pcos", "hypothyroidism"],
    goal: "lose",
    weightChangeRate: 1.0,
    phaseStartedAt: now - 16 * DAY,
  };
  assert.equal(hidesTargets(in14), false);
  assert.equal(isProtected(in14), false);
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

void test("TC-X-12 & TC-X-13 (ISS-092): Senior 60+ <= 300 kcal deficit cap & 0d Diet+Steps mode", () => {
  const senior: ProfileData = {
    ...base,
    sex: "male",
    birthDate: new Date(1962, 0, 1).getTime(),
    height: 1.7,
    weight: 74,
    safety: [],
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
    dietStepsOnly: true,
    goal: "lose",
    weightChangeRate: 0.75,
  };
  const pgInputs = buildNutritionInputs(pgStudent);
  assert.equal(pgInputs.training, "none");
  assert.equal(pgInputs.buildsMuscle, false);
  const pgTargets = computeNutritionTargets(pgInputs);
  assert.ok(pgTargets.calories >= 1200, `Calories fell below female floor: ${pgTargets.calories}`);
});

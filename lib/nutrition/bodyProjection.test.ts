import assert from "node:assert/strict";
import { test } from "node:test";
import assessBody, { LEVEL_MUSCLE } from "@/lib/body/assessBody";
import type { ProfileData } from "@/lib/db/types";
import { getMinBodyFat, projectBody, type Pace } from "./bodyProjection";
import buildNutritionInputs from "./buildNutritionInputs";
import computeNutritionTargets, { computeEnergy } from "./computeNutritionTargets";

type Level = "beginner" | "intermediate" | "advanced";
type Person = Parameters<typeof buildNutritionInputs>[0];

const yearsAgo = (years: number) => {
  const d = new Date();
  d.setFullYear(d.getFullYear() - years);
  d.setDate(d.getDate() - 1);
  return d.getTime();
};

function person(
  sex: ProfileData["sex"],
  age: number,
  weight: number,
  height: number,
  activityLevel: ProfileData["activityLevel"],
): Person {
  return {
    sex,
    birthDate: yearsAgo(age),
    weight,
    height,
    activityLevel,
    goal: "maintain",
    weightChangeRate: 0,
    resistanceTrainingExperience: "beginner",
  };
}

const heavyMan = person("male", 30, 95, 1.78, "moderately_active");
const lightMan = person("male", 25, 58, 1.78, "lightly_active");
const smallOldMan = person("male", 85, 50, 1.55, "sedentary");

const people: [string, Person][] = [
  ["man 95 sedentary", person("male", 30, 95, 1.78, "sedentary")],
  ["man 95 moderate", heavyMan],
  ["man 58 light", lightMan],
  ["man 52 underweight", person("male", 25, 52, 1.78, "lightly_active")],
  ["woman 80 sedentary", person("female", 30, 80, 1.62, "sedentary")],
  ["woman 55 sedentary", person("female", 30, 55, 1.6, "sedentary")],
  ["woman 60y 70", person("female", 60, 70, 1.6, "sedentary")],
  ["man 130", person("male", 45, 130, 1.75, "sedentary")],
];

function plan(p: Person, fat: number, toMuscle: Level, pace?: Pace) {
  const { sex, weight, height } = p;
  const body = assessBody(p);
  const { bodyFat } = body;
  const floor = getMinBodyFat(sex, weight, height, bodyFat);
  return projectBody({
    sex,
    weight,
    height,
    body,
    goalBodyFat: Math.max(floor, Math.min(bodyFat, fat)),
    goalExtraMuscle: LEVEL_MUSCLE[sex][toMuscle],
    inputs: buildNutritionInputs(p),
    pace,
  });
}

for (const [name, p] of people) {
  for (const toMuscle of ["beginner", "intermediate", "advanced"] as const) {
    void test(`${name} to ${toMuscle}: the calories reach the promised weight on time`, (t) => {
      const result = plan(p, p.sex === "male" ? 17.5 : 24, toMuscle);
      let weight = p.weight;
      for (const phase of result.phases) {
        const { weeks, goal, weeklyRateKg, targetWeight, fromWeight } = phase;
        t.diagnostic(
          `${phase.plan}/${goal} ${fromWeight}->${targetWeight} in ${String(weeks)} wk at ${weeklyRateKg}`,
        );
        assert.ok(weeks !== undefined, "out of reach");
        for (let i = 0; i < weeks; i++) {
          const inputs = buildNutritionInputs({ ...p, weight, goal, weightChangeRate: weeklyRateKg });
          const { maintenance, target } = computeEnergy(inputs);
          weight += ((target - maintenance) * 7) / 7700;
          // Macros are rounded to whole grams, so allow a few kcal.
          assert.ok(Math.abs(computeNutritionTargets(inputs).calories - target) < 12);
        }
        assert.ok(Math.abs(weight - targetWeight) <= 1, `ended at ${weight}`);
      }
      assert.equal(result.targetWeight, result.phases.at(-1)?.targetWeight ?? p.weight);
    });
  }
}

void test("a faster pace shortens the timeline", () => {
  const slow = plan(heavyMan, 17.5, "beginner", "slow").weeks;
  const fast = plan(heavyMan, 17.5, "beginner", "fast").weeks;
  assert.ok(slow !== undefined && fast !== undefined && fast < slow);
});

void test("a fat-loss target never exceeds maintenance, even below the calorie floor", () => {
  const { maintenance, target } = computeEnergy(
    buildNutritionInputs({ ...smallOldMan, goal: "lose", weightChangeRate: 0.5 }),
  );
  assert.ok(maintenance < 1600);
  assert.ok(target <= maintenance);
});

void test("no timeline when the floors leave no deficit", () => {
  assert.equal(plan(smallOldMan, 17.5, "beginner").weeks, undefined);
});

void test("gaining never lowers protein below maintenance", () => {
  const protein = (goal: ProfileData["goal"]) =>
    computeNutritionTargets(buildNutritionInputs({ ...lightMan, goal, weightChangeRate: 0.2 }))
      .protein;
  assert.ok(protein("gain") >= protein("maintain"));
});

void test("each activity level burns more than the one before", () => {
  const kcal = (["sedentary", "lightly_active", "moderately_active", "very_active"] as const).map(
    (a) => computeEnergy(buildNutritionInputs(person("male", 30, 80, 1.8, a))).maintenance,
  );
  assert.deepEqual(
    kcal,
    [...new Set(kcal)].sort((a, b) => a - b),
  );
});

void test("under-18s keep the higher calorie floor", () => {
  const teen = person("female", 16, 90, 1.65, "sedentary");
  const bmr = 10 * 90 + 625 * 1.65 - 5 * 16 - 161;
  const { target } = computeEnergy(
    buildNutritionInputs({ ...teen, goal: "lose", weightChangeRate: 1 }),
  );
  assert.ok(target >= bmr * 1.15 - 0.01);
});

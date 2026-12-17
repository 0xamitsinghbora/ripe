import assert from "node:assert/strict";
import { test } from "node:test";
import assessBody, { getLookBand, getLookOptions, type BodyFacts } from "@/lib/body/assessBody";
import { getGoalOptions, getRecommendedGoal, type GoalKey } from "@/lib/body/goals";
import { getMinBodyFat, projectBody, UNDERWEIGHT_BMI } from "./bodyProjection";
import buildNutritionInputs from "./buildNutritionInputs";

function facts(
  sex: "male" | "female",
  age: number,
  weight: number,
  height: number,
  more: Partial<BodyFacts> = {},
): BodyFacts {
  const d = new Date();
  d.setFullYear(d.getFullYear() - age);
  d.setDate(d.getDate() - 1);
  return { sex, birthDate: d.getTime(), weight, height, resistanceTrainingExperience: "beginner", ...more };
}

function goals(f: BodyFacts) {
  const sex = f.sex ?? "male";
  const body = assessBody(f);
  const bmi = f.weight / f.height ** 2;
  const options = getGoalOptions({
    sex,
    bmi,
    body,
    minBodyFat: getMinBodyFat(sex, f.weight, f.height, body.bodyFat),
  });
  const recommended = getRecommendedGoal({
    sex,
    body,
    isUnderweight: bmi < UNDERWEIGHT_BMI,
    options,
  });
  const plan = (key: GoalKey) => {
    const option = options.find((o) => o.key === key);
    assert.ok(option, `no ${key}`);
    return projectBody({
      sex,
      height: f.height,
      weight: f.weight,
      body,
      goalBodyFat: option.bodyFat,
      goalExtraMuscle: option.extraMuscle,
      inputs: buildNutritionInputs({
        ...f,
        sex,
        activityLevel: "moderately_active",
        goal: "maintain",
        weightChangeRate: 0,
      }),
    });
  };
  return { options, recommended, plan, keys: options.map((o) => o.key) };
}

const leanLifter = facts("male", 25, 88, 1.8, {
  resistanceTrainingExperience: "advanced",
  neck: 41,
  waist: 82,
  hip: 98,
});

void test("a lean, muscular person still has somewhere to go, slowly", () => {
  const g = goals(leanLifter);
  assert.ok(g.keys.includes("muscular"), g.keys.join());
  const p = g.plan("muscular");
  assert.equal(p.goal, "gain");
  assert.ok(p.weeks !== undefined && p.weeks / p.muscleKg > 15, `${String(p.weeks)} wk, ${p.muscleKg} kg`);
});

void test("ultra lean is offered when safe, and obese/severely obese are never goals", () => {
  const adultMale = goals(facts("male", 25, 85, 1.78, { resistanceTrainingExperience: "intermediate" }));
  assert.ok(adultMale.keys.includes("ultra_lean"), adultMale.keys.join());
  const ultraPlan = adultMale.plan("ultra_lean");
  assert.ok(ultraPlan.targetBodyFat < 10 && ultraPlan.targetBodyFat >= 8, String(ultraPlan.targetBodyFat));
  assert.ok(!adultMale.keys.some((k) => (k as string) === "obese" || (k as string) === "severely_obese"));
});

void test("nobody under 18 is offered fat loss", () => {
  for (const weight of [48, 62, 80, 110]) {
    const g = goals(facts("male", 16, weight, 1.75));
    for (const { key } of g.options) assert.notEqual(g.plan(key).goal, "lose", `${weight} ${key}`);
  }
  assert.deepEqual(goals(facts("female", 15, 85, 1.6)).keys, ["stay"]);
});

void test("targets ease with age but stay in the same band", () => {
  const fat = (age: number) =>
    goals(facts("female", age, 80, 1.62)).options.find((o) => o.key === "slim")?.bodyFat ?? 0;
  assert.ok(fat(60) > fat(25));
  assert.ok(fat(90) < 26);
});

void test("recommendations fit the body", () => {
  assert.equal(goals(facts("male", 30, 110, 1.78)).recommended, "slim");
  assert.equal(goals(facts("male", 25, 52, 1.78)).recommended, "toned");
  assert.equal(goals(facts("male", 16, 62, 1.75)).recommended, "stay");
  assert.equal(goals(leanLifter).recommended, "stay");
});

void test("every recommendation is on offer", () => {
  for (const sex of ["male", "female"] as const)
    for (const age of [16, 25, 50, 75])
      for (let weight = 40; weight <= 160; weight += 10) {
        const g = goals(facts(sex, age, weight, 1.7));
        assert.ok(g.keys.includes(g.recommended));
      }
});

void test("with much fat to lose, a new lifter cuts part way, then recomps", () => {
  const p = goals(facts("male", 30, 95, 1.78)).plan("muscular");
  assert.deepEqual(p.phases.map((x) => x.plan), ["lose", "recomp"]);
  assert.equal(p.goal, "lose");
  assert.ok(p.phases[0].targetWeight < 95);
});

void test("a new lifter's cut stops well short of the goal's leanness", () => {
  // 173 cm, 68 kg, never lifted: the Toned goal used to cut to 59-60 kg and
  // build back; a short cut and a recomp is gentler and quicker.
  const p = goals(facts("male", 28, 68, 1.73, { resistanceTrainingExperience: "none", country: "IN" })).plan("toned");
  const lowest = Math.min(...p.phases.map((x) => x.targetWeight));
  assert.ok(lowest / 1.73 ** 2 > 21, String(lowest));
  assert.ok(p.weeks !== undefined && p.weeks < 52, String(p.weeks));
});

void test("with much fat to lose, a trained lifter cuts first, then builds", () => {
  const p = goals(facts("male", 30, 100, 1.78, { resistanceTrainingExperience: "intermediate" })).plan("muscular");
  assert.deepEqual(p.phases.map((x) => x.plan), ["lose", "gain"]);
  assert.ok(p.phases[0].targetWeight < p.targetWeight);
});

void test("no plan ends underweight or in an odd place", () => {
  for (const sex of ["male", "female"] as const)
    for (const age of [18, 30, 60])
      for (const experience of ["none", "beginner", "advanced"] as const)
        for (let weight = 45; weight <= 160; weight += 5) {
          const f = facts(sex, age, weight, 1.7, { resistanceTrainingExperience: experience });
          const g = goals(f);
          for (const { key } of g.options) {
            const p = g.plan(key);
            const where = `${sex} ${age} ${weight} ${experience} ${key}`;
            assert.ok(Number.isFinite(p.targetWeight) && Number.isFinite(p.weeklyRateKg), where);
            assert.ok(p.targetBodyFat >= 5 && p.targetBodyFat <= 55, where);
            for (const phase of p.phases) {
              assert.ok(phase.weeklyRateKg >= 0 && phase.weeklyRateKg <= weight * 0.01 + 0.001, where);
              const bmi = phase.targetWeight / 1.7 ** 2;
              assert.ok(bmi >= 18.4, `${where} bmi ${bmi}`);
            }
          }
        }
});

void test("look picker narrows to 2–3 closest look-alike groups, leanest first", () => {
  // Mid-range users get 3 closest options centered around their estimate.
  const mid = getLookOptions(facts("male", 30, 78, 1.75));
  assert.deepEqual(mid, ["fit", "average", "obese"]);
  // Heavy users only see the heavier groups, with the nearest obese variant.
  const heavy = getLookOptions(facts("male", 40, 140, 1.7));
  assert.deepEqual(heavy, ["average", "severely_obese"]);
  // Thin users only see the leaner groups.
  const thin = getLookOptions(facts("male", 22, 50, 1.75));
  assert.deepEqual(thin, ["ultra_lean", "fit"]);
  // Lean and fit women look alike: one of them, narrowed to lean options for a very light build.
  const light = getLookOptions(facts("female", 25, 42, 1.65));
  assert.deepEqual(light, ["ultra_lean", "lean"]);
  // A picked picture stays included and takes its group's place.
  assert.deepEqual(getLookOptions(facts("male", 40, 140, 1.7), "obese"), ["average", "obese"]);
  assert.equal(getLookOptions(facts("male", 40, 140, 1.7), "ultra_lean")[0], "ultra_lean");
});

void test("a picked picture stands for its whole look-alike group", () => {
  assert.deepEqual(getLookBand("male", "obese"), [25, 60]);
  assert.deepEqual(getLookBand("male", "fit"), [15, 20]);
  assert.deepEqual(getLookBand("female", "fit"), [18, 28]);
});

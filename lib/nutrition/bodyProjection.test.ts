import assert from "node:assert/strict";
import { test } from "node:test";
import assessBody, { LEVEL_MUSCLE } from "@/shared/body/assessBody";
import type { ProfileData } from "@/shared/domain";
import {
  findActivityBoost,
  getLossShare,
  getMinBodyFat,
  isSlowedByFloor,
  lossRateAlong,
  projectBody,
  type Pace,
} from "@/shared/nutrition/bodyProjection";
import { projectFor } from "@/shared/body/goalPlan";
import buildNutritionInputs from "@/shared/nutrition/buildNutritionInputs";
import computeNutritionTargets, { computeEnergy } from "@/shared/nutrition/computeNutritionTargets";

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

void test("a never-lifted man builds his first muscle during the cut, not only after it", () => {
  const novice: Person = {
    ...person("male", 30, 90, 1.75, "lightly_active"),
    country: "IN",
    resistanceTrainingExperience: "none",
  };
  const toned = plan(novice, 12.5, "intermediate");
  assert.equal(toned.phases[0].plan, "lose");
  assert.equal(toned.phases[1].plan, "recomp");
  // Was 64 weeks with the cut and the beginner muscle run one after the other.
  assert.ok(toned.weeks !== undefined && toned.weeks <= 45, `took ${String(toned.weeks)} weeks`);
  // Lifting from day one: lifter protein, about 2 g per kg of reference weight.
  const inputs = buildNutritionInputs({ ...novice, goal: toned.goal, weightChangeRate: toned.weeklyRateKg, phases: toned.phases });
  assert.ok(computeNutritionTargets(inputs).protein >= 145);
});

void test("a leaner goal never takes less time: Slim ≤ Toned < Ultra Lean", () => {
  const novice: Person = {
    ...person("male", 30, 80, 1.75, "lightly_active"),
    country: "IN",
    resistanceTrainingExperience: "none",
  };
  for (const pace of ["slow", "standard", "fast"] as const) {
    const slim = plan(novice, 12.5, "beginner", pace).weeks;
    const toned = plan(novice, 12.5, "intermediate", pace).weeks;
    const ultraLean = plan(novice, 8.5, "intermediate", pace).weeks;
    assert.ok(slim !== undefined && toned !== undefined && ultraLean !== undefined, pace);
    assert.ok(slim <= toned, `${pace}: slim ${slim} vs toned ${toned}`);
    assert.ok(ultraLean > toned, `${pace}: ultra lean ${ultraLean} vs toned ${toned}`);
  }
});

void test("a heavier cut is not held to a flat 0.5 kg a week", () => {
  assert.equal(plan(heavyMan, 17.5, "beginner").phases[0].weeklyRateKg, Math.round(95 * 7) / 1000);
});

void test("a faster pace shortens the timeline", () => {
  const slow = plan(heavyMan, 17.5, "beginner", "slow").weeks;
  const fast = plan(heavyMan, 17.5, "beginner", "fast").weeks;
  assert.ok(slow !== undefined && fast !== undefined && fast < slow);
});

void test("more effort shortens a sedentary cut held at the calorie floor", () => {
  // Every effort hits the floor on food alone; the effort's workouts are what differ.
  for (const p of [person("male", 30, 80, 1.75, "sedentary"), person("female", 30, 70, 1.6, "sedentary")]) {
    const fat = p.sex === "male" ? 15 : 25;
    const goal = { bodyFat: fat, extraMuscle: assessBody(p).extraMuscle };
    const [slow, standard, fast] = (["slow", "standard", "fast"] as const).map(
      (pace) => projectFor(p, goal, "sedentary", pace).weeks,
    );
    assert.ok(slow !== undefined && standard !== undefined && fast !== undefined);
    assert.ok(slow > standard && standard > fast, `slow ${slow}, standard ${standard}, fast ${fast}`);
  }
});

void test("more effort shortens muscle-building plans too", () => {
  for (const p of [lightMan, heavyMan]) {
    const weeks = (["slow", "standard", "fast"] as const).map(
      (pace) => plan(p, p.sex === "male" ? 12.5 : 21, "intermediate", pace).weeks,
    );
    const [slow, standard, fast] = weeks;
    assert.ok(slow !== undefined && standard !== undefined && fast !== undefined);
    assert.ok(slow > standard && standard > fast, `slow ${slow}, standard ${standard}, fast ${fast}`);
  }
});

void test("only All in, with a lot of fat to lose, goes past 1% a week", () => {
  assert.equal(getLossShare("fast", { sex: "male", bodyFat: 32 }), 0.015);
  assert.equal(getLossShare("fast", { sex: "male", bodyFat: 27 }), 0.0125);
  assert.equal(getLossShare("fast", { sex: "male", bodyFat: 20 }), 0.01);
  assert.equal(getLossShare("fast", { sex: "female", bodyFat: 37 }), 0.0125);
  assert.equal(getLossShare("fast", { sex: "female", bodyFat: 30 }), 0.01);
  assert.equal(getLossShare("standard", { sex: "male", bodyFat: 40 }), 0.007);
  assert.equal(getLossShare("slow", { sex: "female", bodyFat: 45 }), 0.005);
});

void test("an All in cut steps its rate down as body fat drops", () => {
  const rateAt = lossRateAlong("fast", "male", 100, 35);
  assert.ok(rateAt !== undefined);
  // 65 kg lean: 35% at 100 kg, ~27% at 89 kg, ~19% at 80 kg.
  assert.equal(rateAt(100), 1.5);
  assert.equal(rateAt(89), 1.25);
  assert.equal(rateAt(80), 1);
  assert.equal(lossRateAlong("standard", "male", 100, 35), undefined);
});

void test("a very active man with a lot of fat gets there sooner on All in", () => {
  const big = person("male", 35, 110, 1.75, "very_active");
  const steady = plan(big, 17.5, "beginner", "standard").weeks;
  const allIn = plan(big, 17.5, "beginner", "fast");
  assert.ok(allIn.phases[0].weeklyRateKg > 110 * 0.01, `rate ${allIn.phases[0].weeklyRateKg}`);
  assert.ok(steady !== undefined && allIn.weeks !== undefined && allIn.weeks < steady);
});

void test("someone who doesn't exercise is offered more activity, not a quiet cap", () => {
  const still = person("male", 30, 85, 1.72, "sedentary");
  const project = (activityLevel: ProfileData["activityLevel"]) =>
    plan({ ...still, activityLevel }, 17.5, "beginner", "fast");
  assert.ok(isSlowedByFloor(project("sedentary")));
  const boost = findActivityBoost("sedentary", project);
  assert.ok(boost !== undefined, "no offer");
  const now = project("sedentary").weeks;
  assert.ok(now === undefined || boost.weeks < now, `${boost.weeks} vs ${String(now)}`);
});

void test("no offer when the floor isn't what holds a plan back", () => {
  const active = person("male", 30, 95, 1.78, "very_active");
  const project = (activityLevel: ProfileData["activityLevel"]) =>
    plan({ ...active, activityLevel }, 17.5, "beginner", "slow");
  assert.equal(findActivityBoost("very_active", project), undefined);
});

void test("the calorie floor holds even when maintenance is below it", () => {
  const inputs = buildNutritionInputs({ ...smallOldMan, goal: "lose", weightChangeRate: 0.5 });
  const { maintenance, target } = computeEnergy(inputs);
  assert.ok(maintenance < 1600);
  assert.equal(target, 1600);
  assert.ok(computeNutritionTargets(inputs).calories >= 1600);
});

void test("a small woman's target never rounds under 1,200 kcal", () => {
  for (const height of [1.2, 1.35, 1.45]) {
    for (const weight of [38, 45, 54]) {
      const data = { ...person("female", 60, weight, height, "sedentary"), goal: "lose" as const, weightChangeRate: 1 };
      const { calories } = computeNutritionTargets(buildNutritionInputs(data));
      assert.ok(calories >= 1200, `${height} m, ${weight} kg: ${calories}`);
    }
  }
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

test("a very thin, tall man regaining weight ends no fatter than the lean-gain ceiling", () => {
  const tall = person("male", 25, 58, 1.956, "lightly_active");
  // The muscle-building goals, which end at 72-78 kg.
  for (const level of ["intermediate", "advanced"] as const) {
    const result = plan(tall, assessBody(tall).bodyFat, level);
    assert.equal(result.plan, "gain");
    assert.ok(result.targetBodyFat <= 19.5 + 1e-6, `${level}: ${result.targetBodyFat}% body fat`);
  }
});

void test("a normal-weight woman new to lifting starts with a recomp near maintenance, not a cut", () => {
  // 25, 152-160 cm, 54 kg, aiming for Toned; with the rounder belly
  // picture there's enough fat for the old rule to cut first.
  for (const [height, look] of [[1.52, "average"], [1.57, "obese"], [1.6, "obese"]] as const) {
    const woman = { ...person("female", 25, 54, height, "lightly_active"), look: { key: look, weight: 54 } };
    const projection = plan(woman, 21, "intermediate");
    assert.equal(projection.phases[0]?.plan, "recomp", `${height}: ${JSON.stringify(projection.phases)}`);
    const { maintenance, target } = computeEnergy(
      buildNutritionInputs({ ...woman, goal: projection.goal, weightChangeRate: projection.weeklyRateKg }),
    );
    assert.ok(maintenance - target < 200, `${height}: ${String(maintenance)} vs ${String(target)}`);
  }
});

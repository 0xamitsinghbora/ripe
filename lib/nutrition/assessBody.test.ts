import assert from "node:assert/strict";
import { test } from "node:test";
import assessBody, { experienceFromPushups, neutralTrouserSize, LEVEL_MUSCLE, type BodyFacts } from "@/shared/body/assessBody";
import { getPlanRange, PLAN_RANGE } from "@/shared/nutrition/planTime";
import { projectBody } from "@/shared/nutrition/bodyProjection";
import buildNutritionInputs from "@/shared/nutrition/buildNutritionInputs";

const yearsAgo = (years: number) => {
  const d = new Date();
  d.setFullYear(d.getFullYear() - years);
  d.setDate(d.getDate() - 1);
  return d.getTime();
};

/** 88 kg, 1.80 m, lifting for years. BMI alone says 22%, a tape 11%. */
const lifter: BodyFacts = {
  sex: "male",
  birthDate: yearsAgo(25),
  height: 1.8,
  weight: 88,
  resistanceTrainingExperience: "advanced",
};
const beginner: BodyFacts = { ...lifter, resistanceTrainingExperience: "beginner" };

void test("training lowers the BMI estimate", () => {
  const plain = assessBody(beginner).bodyFat;
  const trained = assessBody(lifter).bodyFat;
  assert.ok(Math.abs(plain - 22.1) < 0.5, String(plain));
  assert.ok(trained > 14 && trained < 18, String(trained));
});

void test("a tape beats everything and narrows the range", () => {
  const tape = assessBody({ ...lifter, neck: 41, waist: 82, hip: 98 });
  const none = assessBody(lifter);
  assert.equal(tape.source, "tape");
  assert.ok(Math.abs(tape.bodyFat - 11.2) < 0.5, String(tape.bodyFat));
  assert.equal(tape.muscle, "advanced");
  assert.ok(tape.high - tape.low < none.high - none.low);
});

void test("a picture that agrees narrows the range and moves nothing", () => {
  const before = assessBody(lifter);
  const after = assessBody({ ...lifter, look: { key: "fit", weight: 88 } });
  assert.equal(after.bodyFat, before.bodyFat);
  assert.ok(after.high - after.low < before.high - before.low);
});

void test("a picture that disagrees pulls toward its band", () => {
  const { bodyFat } = assessBody({ ...beginner, look: { key: "lean", weight: 88 } });
  assert.ok(bodyFat > 15 && bodyFat < 18, String(bodyFat));
});

void test("a picture is ignored once weight has changed a lot", () => {
  const stale = assessBody({ ...beginner, look: { key: "lean", weight: 100 } });
  assert.equal(stale.bodyFat, assessBody(beginner).bodyFat);
  assert.equal(stale.source, "bmi");
});

void test("years of lifting alone don't make a muscular body", () => {
  const soft = assessBody({ ...lifter, neck: 38, waist: 98, hip: 104 });
  assert.equal(soft.muscle, "beginner");
});

void test("never lifting experience resolves to never muscle on untrained/skinny-fat bodies", () => {
  const untrained = assessBody({
    ...beginner,
    resistanceTrainingExperience: "none",
    look: { key: "average", weight: 88 },
  });
  assert.equal(untrained.muscle, "never");
  assert.equal(untrained.isNewLifter, true);
});

void test("the range always holds the estimate", () => {
  for (const weight of [40, 60, 90, 160]) {
    const a = assessBody({ ...beginner, weight });
    assert.ok(a.low <= a.bodyFat && a.bodyFat <= a.high);
  }
});

function buildMuscle(facts: BodyFacts) {
  const body = assessBody(facts);
  return projectBody({
    sex: facts.sex ?? "male",
    height: facts.height,
    weight: facts.weight,
    body,
    goalBodyFat: Math.min(body.bodyFat, 17.5),
    goalExtraMuscle: LEVEL_MUSCLE[facts.sex ?? "male"].advanced,
    inputs: buildNutritionInputs({
      ...facts,
      sex: facts.sex ?? "male",
      activityLevel: "moderately_active",
      goal: "maintain",
      weightChangeRate: 0,
    }),
  });
}

void test("nobody is promised muscle past the natural ceiling", () => {
  const facts = { ...beginner, birthDate: yearsAgo(45), weight: 130, height: 1.75 };
  const plan = buildMuscle(facts);
  const lean = plan.targetWeight * (1 - plan.targetBodyFat / 100);
  assert.ok(lean / 1.75 ** 2 <= 25.1, String(lean / 1.75 ** 2));
});

void test("muscle already there is not promised again, and veterans build slower", () => {
  const fresh = buildMuscle(beginner);
  const soft = buildMuscle({ ...lifter, neck: 38, waist: 98, hip: 104 });
  const part = buildMuscle({ ...lifter, resistanceTrainingExperience: "intermediate" });
  assert.ok(part.muscleKg > 0 && part.muscleKg < fresh.muscleKg);
  assert.ok(soft.weeks !== undefined && fresh.weeks !== undefined);
  assert.ok(soft.weeks / soft.muscleKg > fresh.weeks / fresh.muscleKg);
});

/** 80 kg, 1.75 m, 30, a little lifting: BMI alone can't tell fat from muscle. */
const average: BodyFacts = {
  sex: "male",
  birthDate: yearsAgo(30),
  height: 1.75,
  weight: 80,
  resistanceTrainingExperience: "beginner",
};

void test("a trouser size tells fat from muscle at the same weight", () => {
  const none = assessBody(average);
  const slim = assessBody({ ...average, trouser: { size: 30, weight: 80 } });
  const wide = assessBody({ ...average, trouser: { size: 38, weight: 80 } });
  assert.equal(slim.source, "waist");
  assert.ok(wide.bodyFat - slim.bodyFat > 4, `${slim.bodyFat} ${wide.bodyFat}`);
  assert.ok(slim.bodyFat < none.bodyFat && wide.bodyFat > none.bodyFat);
  assert.ok(slim.extraMuscle > none.extraMuscle);
  assert.ok(slim.high - slim.low < none.high - none.low);
});

void test("a trouser size goes stale with weight, and doesn't count for minors", () => {
  const stale = assessBody({ ...average, weight: 90, trouser: { size: 30, weight: 80 } });
  assert.equal(stale.source, "bmi");
  const teen = assessBody({ ...average, birthDate: yearsAgo(16), trouser: { size: 30, weight: 80 } });
  assert.equal(teen.source, "bmi");
});

void test("a tape still beats a trouser size", () => {
  const both = assessBody({ ...lifter, neck: 41, waist: 82, hip: 98, trouser: { size: 36, weight: 88 } });
  assert.equal(both.source, "tape");
  assert.ok(Math.abs(both.bodyFat - 11.2) < 0.5, String(both.bodyFat));
});

void test("South Asian bodies carry more fat at the same BMI", () => {
  const elsewhere = assessBody({ ...average, country: "US" }).bodyFat;
  const india = assessBody({ ...average, country: "IN" }).bodyFat;
  assert.ok(Math.abs(india - elsewhere - 3) < 0.01, `${elsewhere} ${india}`);
});

void test("the less we know about the body, the wider the timeline", () => {
  assert.deepEqual(getPlanRange(3), PLAN_RANGE);
  assert.deepEqual(getPlanRange(), PLAN_RANGE);
  const unsure = getPlanRange(6);
  assert.ok(unsure.early < PLAN_RANGE.early && unsure.late > PLAN_RANGE.late);
  assert.ok(getPlanRange(4.5).late < unsure.late);
  // A remembered weight widens it until weigh-ins replace it.
  assert.ok(getPlanRange(3, false).late > PLAN_RANGE.late);
});

void test("push-ups stand in for years of lifting", () => {
  assert.equal(experienceFromPushups(0), "none");
  assert.equal(experienceFromPushups(3), "advanced");
  // Can't do many push-ups: no muscle is assumed, whatever the gym membership says.
  const weak = assessBody({ ...average, resistanceTrainingExperience: experienceFromPushups(0) });
  const strong = assessBody({ ...average, resistanceTrainingExperience: experienceFromPushups(2) });
  assert.ok(strong.bodyFat < weak.bodyFat);
});

void test("the neutral trouser size leaves the estimate where height and weight put it", () => {
  for (const facts of [
    { ...beginner, height: 1.73, weight: 68, country: "IN" },
    { ...beginner, sex: "female" as const, height: 1.55, weight: 58, country: "IN" },
    beginner,
  ]) {
    const size = neutralTrouserSize(facts);
    const without = assessBody(facts).bodyFat;
    const withSize = assessBody({ ...facts, trouser: { size, weight: facts.weight } }).bodyFat;
    // Sizes are whole inches, so within about half a point.
    assert.ok(Math.abs(withSize - without) < 0.6, `${size}": ${withSize} vs ${without}`);
  }
});

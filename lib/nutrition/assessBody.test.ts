import assert from "node:assert/strict";
import { test } from "node:test";
import assessBody, { LEVEL_MUSCLE, type BodyFacts } from "@/lib/body/assessBody";
import { projectBody } from "./bodyProjection";
import buildNutritionInputs from "./buildNutritionInputs";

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

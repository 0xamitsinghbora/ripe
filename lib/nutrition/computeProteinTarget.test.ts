import assert from "node:assert/strict";
import test from "node:test";
import computeProteinTarget, { proteinPerKg, referenceWeight, type ProteinInputs } from "./computeProteinTarget";

const person = (p: Partial<ProteinInputs> = {}): ProteinInputs => ({
  sex: "male",
  age: 30,
  weight: 70,
  bodyFat: 15,
  activityLevel: "moderately_active",
  liftingExperience: "none",
  goal: "maintain",
  ...p,
});
const g = (p: Partial<ProteinInputs> = {}) => Math.round(computeProteinTarget(person(p)));

void test("a sedentary adult gets a little over the ICMR-NIN RDA (0.83 g/kg)", () => {
  assert.equal(proteinPerKg(person({ activityLevel: "sedentary" })), 0.9);
  assert.equal(g({ sex: "female", weight: 55, bodyFat: 25, activityLevel: "sedentary" }), 50);
});

void test("lifters get about 1.6 g/kg, where muscle gain plateaus, a little more when advanced", () => {
  assert.equal(g({ liftingExperience: "beginner" }), 112);
  assert.ok(g({ liftingExperience: "advanced" }) > g({ liftingExperience: "beginner" }));
});

void test("kidney disease caps protein at 0.8 g/kg, even for lifters", () => {
  assert.equal(proteinPerKg(person({ kidneyDisease: true })), 0.8);
  assert.equal(proteinPerKg(person({ kidneyDisease: true, liftingExperience: "advanced", age: 70 })), 0.8);
});

void test("a deficit adds protein; a surplus doesn't", () => {
  assert.ok(g({ goal: "lose" }) > g());
  assert.equal(g({ goal: "gain" }), g());
  assert.equal(proteinPerKg(person({ goal: "lose", liftingExperience: "beginner" })), 2.0);
});

void test("never past 2.2 g/kg, the most any study found useful", () => {
  assert.ok(proteinPerKg(person({ goal: "lose", liftingExperience: "advanced", activityLevel: "very_active" })) <= 2.2);
});

void test("extra body fat doesn't raise protein: dosed on lean mass at a typical body fat", () => {
  // 100 kg at 35% fat: 65 kg lean, fed like a 76.5 kg man.
  assert.equal(Math.round(referenceWeight("male", 100, 35) * 10) / 10, 76.5);
  // A lean person is dosed on their real weight.
  assert.equal(referenceWeight("male", 70, 10), 70);
  // Women carry more fat at a healthy weight, so the same body fat counts less against them.
  assert.ok(referenceWeight("female", 70, 30) > referenceWeight("male", 70, 30));
});

void test("older adults, teenagers and pregnancy get higher floors", () => {
  assert.equal(proteinPerKg(person({ age: 70, activityLevel: "sedentary" })), 1.2);
  assert.equal(proteinPerKg(person({ age: 55, activityLevel: "sedentary" })), 1.0);
  assert.equal(proteinPerKg(person({ age: 16, activityLevel: "sedentary" })), 1.0);
  assert.equal(proteinPerKg(person({ sex: "female", pregnant: true, activityLevel: "sedentary" })), 1.1);
});

void test("typical users land far below the old 2.0-2.6 g/kg of lean mass", () => {
  // 70 kg man, 20% fat, active, losing weight, no lifting: was 2.6 x 56 = 146 g.
  assert.equal(g({ bodyFat: 20, goal: "lose" }), 105);
  // 60 kg woman, 30% fat, sedentary, losing: was 2.5 x 42 = 105 g.
  assert.equal(g({ sex: "female", weight: 60, bodyFat: 30, activityLevel: "sedentary", goal: "lose" }), 78);
});

void test("a muscle-building plan gets lifter protein, even with no lifting history or a desk job", () => {
  const builder = { liftingExperience: "none", activityLevel: "sedentary", buildsMuscle: true } as const;
  assert.equal(proteinPerKg(person(builder)), 1.6);
  assert.equal(proteinPerKg(person({ ...builder, goal: "lose" })), 2.0);
  // 90 kg, 175 cm, 29% fat, never lifted, cutting before a recomp: about 150 g.
  assert.equal(g({ ...builder, goal: "lose", weight: 90, bodyFat: 29 }), 150);
});

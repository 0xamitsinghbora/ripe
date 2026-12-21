import assert from "node:assert/strict";
import { test } from "node:test";
import computeMacroTargets from "./computeMacroTargets";

const base = {
  sex: "female" as const,
  age: 26,
  height: 1.52,
  weight: 62,
  bodyFat: 32,
  activityLevel: "lightly_active" as const,
  weeklyWorkouts: "0-2" as const,
  training: "none" as const,
  liftingExperience: "none" as const,
  goal: "lose" as const,
  calorieTarget: 1800,
};

test("lifestyleManaged raises fat share to 28% and moderates carbs on cuts", () => {
  const regular = computeMacroTargets(base);
  const managed = computeMacroTargets({ ...base, lifestyleManaged: true });

  assert.ok(managed.fat > regular.fat, `expected managed fat (${managed.fat}) > regular (${regular.fat})`);
  assert.ok(managed.carbs < regular.carbs, `expected managed carbs (${managed.carbs}) < regular (${regular.carbs})`);
  assert.equal(managed.fat, Math.round((1800 * 0.28) / 9));
});

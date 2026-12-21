import assert from "node:assert/strict";
import { test } from "node:test";
import computeMacroTargets from "./computeMacroTargets";
import computeProteinTarget from "./computeProteinTarget";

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

test("doses fat floor off referenceWeight and caps share at 35% for heavier users", () => {
  const cases = [
    { sex: "female" as const, weight: 120, bodyFat: 45, calorieTarget: 1200, lifestyleManaged: false },
    { sex: "female" as const, weight: 100, bodyFat: 42, calorieTarget: 1200, lifestyleManaged: false },
    { sex: "male" as const, weight: 130, bodyFat: 40, calorieTarget: 1600, lifestyleManaged: false },
    { sex: "female" as const, weight: 120, bodyFat: 45, calorieTarget: 1400, lifestyleManaged: true },
  ];

  for (const c of cases) {
    const input = { ...base, ...c };
    const macros = computeMacroTargets(input);
    const fatShare = (macros.fat * 9) / c.calorieTarget;
    const expectedProtein = Math.round(computeProteinTarget(input));

    assert.ok(fatShare >= 0.2 && fatShare <= 0.355, `fat share ${(fatShare * 100).toFixed(1)}% out of bounds`);
    assert.equal(macros.protein, expectedProtein, `protein displaced for ${c.weight} kg ${c.sex}`);
    assert.ok(macros.carbs >= 60, `expected sustainable carbs for ${c.weight} kg ${c.sex}, got ${macros.carbs}g`);
  }
});

import assert from "node:assert/strict";
import { test } from "node:test";
import { applyCustomTargets, customFor, isCustom, planProfile } from "./customTargets";
import { rebalanceMacros, withCalories } from "./rebalanceMacros";

const plan = { calories: 2100, protein: 110, fat: 70, carbs: 258 };

void test("a stored change gives the same numbers back", () => {
  const fewer = withCalories(plan, 1950);
  assert.deepEqual(applyCustomTargets(plan, customFor(plan, fewer), 1600), fewer);
  const protein = rebalanceMacros(fewer, { macro: "protein", grams: 125 });
  const back = applyCustomTargets(plan, customFor(plan, protein), 1600);
  assert.equal(back.calories, 1950);
  assert.equal(back.protein, 125);
  assert.equal(back.fat, protein.fat);
});

void test("the plan's own numbers store nothing", () => {
  assert.deepEqual(customFor(plan, plan), { kcalShift: undefined, macroSplit: undefined });
  assert.equal(applyCustomTargets(plan, {}, 1600), plan);
});

void test("a change follows the plan when it moves, but not under the floor", () => {
  const next = { calories: 1700, protein: 110, fat: 57, carbs: 187 };
  assert.equal(applyCustomTargets(next, { kcalShift: 100 }, 1600).calories, 1800);
  assert.equal(applyCustomTargets(next, { kcalShift: -300 }, 1600).calories, 1600);
});

void test("the server sees the plan's targets, not the user's", () => {
  const profile = { targets: withCalories(plan, 1900), suggestedTargets: plan, hasCompletedOnboarding: true };
  assert.equal(planProfile(profile).targets, plan);
  assert.equal(isCustom(profile), true);
  assert.equal(isCustom({ targets: plan }), false);
  assert.equal(isCustom({ targets: plan, suggestedTargets: plan }), false);
});

import assert from "node:assert/strict";
import { test } from "node:test";
import type { DietPlanMeal } from "@/shared/plans";
import { MAX_SCALE, MIN_SCALE, rebalanceDay } from "./rebalance";

/** A meal of one food: 100 g at `kcal` per 100 g, protein a fifth of it. */
const meal = (name: string, kcal: number): DietPlanMeal => ({
  name,
  foods: [{ name, grams: 100, macros: { protein: kcal / 20, carbs: kcal / 8, fat: kcal / 36 }, calories: kcal, fiber: 4 }],
  totalCalories: kcal,
  totalMacros: { protein: kcal / 20, carbs: kcal / 8, fat: kcal / 36 },
});
// 2000 kcal: breakfast 500, lunch 700, snack 200, dinner 600.
const day = [meal("Poha", 500), meal("Dal Chawal", 700), meal("Chana", 200), meal("Roti Sabzi", 600)];
const all = () => true;

void test("on course, nothing moves", () => {
  const out = rebalanceDay({ meals: day, isAhead: all, eatenKcal: 0, targetKcal: 2000 });
  assert.equal(out.scale, 1);
  assert.deepEqual(out.meals, day);
  // Breakfast eaten as planned, plus a chai: still inside ±7%.
  const after = rebalanceDay({ meals: day, isAhead: (i) => i > 0, eatenKcal: 580, targetKcal: 2000 });
  assert.equal(after.scale, 1);
});

void test("a heavy lunch makes what's left lighter", () => {
  // Breakfast and lunch ticked off, plus a 400 kcal samosa: 1600 eaten, 800 planned ahead.
  const out = rebalanceDay({ meals: day, isAhead: (i) => i >= 2, eatenKcal: 1600, targetKcal: 2000 });
  assert.equal(out.scale, MIN_SCALE); // 400 / 800 = 0.5, held at 0.6
  assert.deepEqual(out.meals.slice(0, 2), day.slice(0, 2));
  assert.equal(out.meals[3].foods[0].grams, 60);
  assert.equal(out.meals[3].totalCalories, 360);
  assert.equal(out.meals[3].fiber, 2.4);
});

void test("a skipped breakfast makes the rest a little bigger", () => {
  const out = rebalanceDay({ meals: day, isAhead: (i) => i > 0, eatenKcal: 0, targetKcal: 2000 });
  // 2000 / 1500 = 1.33, capped at MAX_SCALE (1.25) so single meals stay realistic.
  assert.equal(out.scale, MAX_SCALE);
  assert.equal(out.meals[1].foods[0].grams, 125);
  assert.equal(out.meals[0], day[0]);
});

void test("never past the most a meal may grow", () => {
  const out = rebalanceDay({ meals: day, isAhead: (i) => i === 3, eatenKcal: 200, targetKcal: 2000 });
  assert.equal(out.scale, MAX_SCALE);
  assert.equal(out.meals[3].foods[0].grams, 125);
});

void test("nothing ahead, or no target: the day stands", () => {
  assert.equal(rebalanceDay({ meals: day, isAhead: () => false, eatenKcal: 2600, targetKcal: 2000 }).scale, 1);
  assert.equal(rebalanceDay({ meals: day, isAhead: all, eatenKcal: 900, targetKcal: 0 }).scale, 1);
});

void test("a new target from a weigh-in carries into the plan", () => {
  // Plan made for 2000; the check-in moved the target to 1800 (10% down, outside the range).
  const out = rebalanceDay({ meals: day, isAhead: all, eatenKcal: 0, targetKcal: 1800 });
  assert.ok(Math.abs(out.scale - 0.9) < 1e-9);
  assert.equal(out.meals[0].foods[0].grams, 90);
});

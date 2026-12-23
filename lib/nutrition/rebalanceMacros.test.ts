import assert from "node:assert/strict";
import { test } from "node:test";
import { macroRange, rebalanceMacros, withCalories, withDayAdjustments } from "./rebalanceMacros";

const targets = { calories: 2100, protein: 110, fat: 70, carbs: 258 };
const kcal = (t: typeof targets) => t.protein * 4 + t.carbs * 4 + t.fat * 9;

void test("protein and fat take from carbs, and the calories stay", () => {
  const protein = rebalanceMacros(targets, { macro: "protein", grams: 115 });
  assert.deepEqual(protein, { calories: 2100, protein: 115, fat: 70, carbs: 253 });
  const fat = rebalanceMacros(targets, { macro: "fat", grams: 75 });
  assert.equal(fat.protein, 110);
  assert.ok(Math.abs(kcal(fat) - 2100) <= 2);
});

void test("carbs take from fat, protein stays", () => {
  const next = rebalanceMacros(targets, { macro: "carbs", grams: 268 });
  assert.equal(next.protein, 110);
  assert.equal(next.fat, 65);
  assert.ok(Math.abs(kcal(next) - 2100) <= 5);
});

void test("no macro leaves its safe range", () => {
  const most = rebalanceMacros(targets, { macro: "protein", grams: 900 });
  assert.equal(most.protein, macroRange(targets, "protein").max);
  assert.ok(most.carbs * 4 >= 2100 * 0.05 - 4);
  const least = rebalanceMacros(targets, { macro: "fat", grams: 0 });
  assert.equal(least.fat, 35);
  const carbs = rebalanceMacros(targets, { macro: "carbs", grams: 900 });
  assert.ok(carbs.fat >= 34);
});

void test("fewer calories come out of carbs, then fat, then protein", () => {
  assert.deepEqual(withCalories(targets, 2000), { calories: 2000, protein: 110, fat: 70, carbs: 233 });
  const low = withCalories({ calories: 1600, protein: 200, fat: 80, carbs: 20 }, 1200);
  assert.ok(low.protein <= 150);
  assert.ok(low.fat >= 20);
  assert.ok(low.carbs >= 0);
  assert.ok(Math.abs(kcal(low) - 1200) <= 6);
});

void test("withDayAdjustments applies cycle-phase macro deltas instead of dumping into carbs", () => {
  const female = { calories: 1532, protein: 91, fat: 48, carbs: 184 };
  const luteal = { kcalDelta: 100, proteinDeltaG: 0, carbsDeltaG: 15, fatDeltaG: 4 };
  assert.deepEqual(withDayAdjustments(female, 1632, luteal), {
    calories: 1632,
    protein: 91,
    carbs: 199,
    fat: 52,
  });
  // Combined with festival banking (-100) + luteal (+100) -> net kcal unchanged, phase macros still apply
  assert.deepEqual(withDayAdjustments(female, 1532, luteal), {
    calories: 1532,
    protein: 91,
    carbs: 174,
    fat: 52,
  });
  // Non-cycle day adjustment preserves existing withCalories behavior
  assert.deepEqual(withDayAdjustments(targets, 2000), withCalories(targets, 2000));
});

import assert from "node:assert/strict";
import { test } from "node:test";
import {
  budgetLadder,
  canSkipBreakfast,
  mealPatternOf,
  mergeAllergies,
  nearestBreakfastHour,
  parsePrices,
  settingsOfPattern,
  toggleAllergy,
  typedPrices,
  withProtein,
} from "./planSetup";

test("meal patterns go both ways", () => {
  assert.equal(mealPatternOf(4, false), "4");
  assert.equal(mealPatternOf(2, false), "fasting");
  assert.equal(mealPatternOf(3, true), "fasting");
  assert.deepEqual(settingsOfPattern("5"), { mealsPerDay: 5, ramzanMode: false });
  assert.deepEqual(settingsOfPattern("fasting"), { mealsPerDay: 2, ramzanMode: true });
  assert.equal(canSkipBreakfast("3"), true);
  assert.equal(canSkipBreakfast("4"), false);
});

test("nearestBreakfastHour", () => {
  assert.equal(nearestBreakfastHour(8 * 60 + 30), 8);
  assert.equal(nearestBreakfastHour(5 * 60), 7);
  assert.equal(nearestBreakfastHour(11 * 60), 9);
});

test("prices: blank and broken are left out", () => {
  assert.equal(parsePrices({}), undefined);
  assert.equal(parsePrices({ milk: "", eggs: "abc", paneer: "-4" }), undefined);
  assert.deepEqual(parsePrices({ milk: " 64 ", eggs: "0" }), { milk: 64 });
  assert.deepEqual(typedPrices({ milk: 64 }), { milk: "64" });
  assert.deepEqual(typedPrices(undefined), {});
});

test("allergies: merged once each, toggled", () => {
  assert.deepEqual(mergeAllergies(["none"], ""), []);
  assert.deepEqual(mergeAllergies(["nuts"], "Sesame, nuts, , mustard"), ["nuts", "sesame", "mustard"]);
  assert.deepEqual(toggleAllergy(["none"], "nuts"), ["nuts"]);
  assert.deepEqual(toggleAllergy(["nuts", "soy"], "nuts"), ["soy"]);
});

test("budgetLadder: from the budget up to what's needed", () => {
  const ladder = budgetLadder(100, 160);
  assert.equal(ladder[0], 3000);
  assert.equal(ladder.at(-1), 4800);
  assert.equal(ladder.length, 4);
  assert.equal(budgetLadder(100, 100).length, 1);
});

test("withProtein: the calories stay the same", () => {
  const macros = { protein: 120, carbs: 200, fat: 50 };
  assert.deepEqual(withProtein(macros, undefined), macros);
  assert.deepEqual(withProtein(macros, 90), { protein: 90, carbs: 230, fat: 50 });
});

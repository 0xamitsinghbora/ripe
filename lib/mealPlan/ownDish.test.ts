import assert from "node:assert/strict";
import { test } from "node:test";
import { dishExample, plannedDifference } from "./ownDish";

void test("dishExample: one for each meal, and a general one", () => {
  assert.equal(dishExample("breakfast"), "Masala dosa");
  assert.equal(dishExample("snack"), "Bhel puri");
  assert.equal(dishExample(undefined), "Butter chicken");
});

void test("plannedDifference: more, less, about the same, or nothing to compare", () => {
  assert.equal(plannedDifference(540, 420, "Breakfast"), "120 kcal more than the breakfast in your plan.");
  assert.equal(plannedDifference(300, 420, "Dinner"), "120 kcal less than the dinner in your plan.");
  assert.equal(plannedDifference(430, 420, "Lunch"), "About the same as the lunch in your plan.");
  assert.equal(plannedDifference(430, undefined, "Lunch"), undefined);
  assert.equal(plannedDifference(430, 420, undefined), undefined);
  assert.equal(plannedDifference(430, 0, "Lunch"), undefined);
});

import assert from "node:assert/strict";
import { test } from "node:test";
import { diningOutTips } from "./diningOutTips";

void test("diningOutTips tailors protein tips to diet and meal type", () => {
  const nonVeg = diningOutTips({
    meal: { mealType: "dinner", foods: [] },
    diet: "none",
  });
  assert.ok(nonVeg.proteinTips.some((t) => /chicken|eggs/i.test(t)));
  assert.ok(nonVeg.orderingTips.some((t) => /tandoori|oil/i.test(t)));

  const veg = diningOutTips({
    meal: { mealType: "lunch", foods: [] },
    diet: "vegetarian",
  });
  assert.ok(veg.proteinTips.every((t) => !/chicken|fish|egg/i.test(t)));
  assert.ok(veg.proteinTips.some((t) => /paneer|dal|curd/i.test(t)));

  const vegan = diningOutTips({
    meal: { mealType: "snack", foods: [] },
    diet: "vegan",
  });
  assert.ok(vegan.proteinTips.every((t) => !/curd|paneer|whey|egg|chicken/i.test(t)));
  assert.ok(vegan.proteinTips.some((t) => /chana|peanuts|plant/i.test(t)));
});

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { DietPlanMeal } from "@/shared/plans";
import { costValue, swapReason } from "./swapReason";

const meal = (over: Partial<DietPlanMeal>): DietPlanMeal => ({
  name: "Meal",
  foods: [],
  totalCalories: 600,
  ...over,
});

const original = meal({
  name: "Paneer bhurji and rotis",
  totalMacros: { protein: 32, carbs: 60, fat: 20 },
  estimatedCost: "₹ 90",
  minutes: { active: 30, total: 30 },
});

describe("swapReason", () => {
  it("leads with time by default", () => {
    const alt = meal({ minutes: { active: 15, total: 20 }, totalMacros: { protein: 40, carbs: 50, fat: 18 } });
    assert.equal(swapReason(alt, original), "15 min · +8 g protein");
  });

  it("leads with what the picked chip asked for", () => {
    const alt = meal({ minutes: { active: 15, total: 20 }, totalMacros: { protein: 40, carbs: 50, fat: 18 }, estimatedCost: "₹ 60" });
    assert.equal(swapReason(alt, original, { preference: "more_protein" }), "+8 g protein · 15 min");
    assert.equal(swapReason(alt, original, { preference: "cheaper" }), "Cheaper · 15 min");
  });

  it("says when a swap uses a pantry staple", () => {
    const alt = meal({ foods: [{ name: "Rajma Masala (Red Kidney Beans)", grams: 150, macros: { protein: 12, carbs: 30, fat: 1 } }] });
    assert.equal(swapReason(alt, original, { pantry: ["rajma"] }), "Uses what you have");
    assert.equal(swapReason(alt, original, { pantry: ["oats"] }), "");
  });

  it("is empty when nothing stands out", () => {
    assert.equal(swapReason(meal({}), original), "");
    assert.equal(swapReason(meal({ totalMacros: { protein: 33, carbs: 60, fat: 20 } }), original), "");
  });

  it("does not call a meal cheaper by a rounding difference", () => {
    assert.equal(swapReason(meal({ estimatedCost: "₹ 85" }), original), "");
  });
});

describe("costValue", () => {
  it("reads formatted amounts", () => {
    assert.equal(costValue("₹ 1,240"), 1240);
    assert.equal(costValue("$3.50"), 3.5);
    assert.equal(costValue(undefined), undefined);
    assert.equal(costValue("free"), undefined);
  });
});

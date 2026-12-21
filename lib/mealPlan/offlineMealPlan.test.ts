import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { DietPlan } from "@/shared/plans";
import { isCachedPlanCompatible, scaleCachedMealPlan } from "./offlineMealPlan";

const basePlan: DietPlan = {
  id: "plan-1",
  dietaryPreference: "vegetarian",
  allergies: ["peanut"],
  days: [
    {
      veg: true,
      nutrition: {
        fiber: 28,
        fiberTarget: 25,
        probiotics: ["Plain Curd"],
        prebiotics: ["Oats"],
        richIn: ["iron", "calcium"],
        energyDensity: 1.3,
      },
      meals: [
        {
          id: "m1",
          name: "Dal Rice",
          mealType: "lunch",
          foods: [
            { name: "Cooked Moong Dal", grams: 200, calories: 200, macros: { protein: 14, carbs: 30, fat: 3 }, fiber: 6 },
          ],
          totalCalories: 200,
          totalMacros: { protein: 14, carbs: 30, fat: 3 },
        },
      ],
      totalCalories: 1500,
      totalMacros: { protein: 60, carbs: 200, fat: 50 },
    },
  ],
  fastingDay: {
    meals: [
      {
        id: "f1",
        name: "Sabudana Khichdi",
        mealType: "lunch",
        foods: [{ name: "Sabudana Khichdi", grams: 200, calories: 300, macros: { protein: 4, carbs: 55, fat: 7 } }],
        totalCalories: 300,
        totalMacros: { protein: 4, carbs: 55, fat: 7 },
      },
    ],
    totalCalories: 300,
    totalMacros: { protein: 4, carbs: 55, fat: 7 },
  },
};

describe("offlineMealPlan", () => {
  it("rejects cached plan when diet, allergies, or fasting flag differ", () => {
    assert.equal(
      isCachedPlanCompatible(basePlan, { dietaryPreference: "vegetarian", allergies: ["peanut"] }),
      true,
    );
    assert.equal(
      isCachedPlanCompatible(basePlan, { dietaryPreference: "vegetarian", allergies: ["none"] }),
      true,
    );
    assert.equal(
      isCachedPlanCompatible(basePlan, { dietaryPreference: "vegan", allergies: ["peanut"] }),
      false,
    );
    assert.equal(
      isCachedPlanCompatible(basePlan, { dietaryPreference: "jain", allergies: ["peanut"] }),
      false,
    );
    assert.equal(
      isCachedPlanCompatible(basePlan, { dietaryPreference: "vegetarian", allergies: ["peanut", "dairy"] }),
      false,
    );
    assert.equal(
      isCachedPlanCompatible(basePlan, { dietaryPreference: "vegetarian", allergies: ["peanut"], fast: "fasting" }),
      false,
    );
  });

  it("preserves day veg/nutrition metadata and scales fastingDay", () => {
    let seq = 0;
    const scaled = scaleCachedMealPlan(
      basePlan,
      {
        locale: { countryCode: "IN", currencySymbol: "₹", isIndianRegion: true },
        dietaryPreference: "vegetarian",
        allergies: ["peanut"],
        monthlyBudget: "moderate",
        targetCalories: 1800,
      },
      () => `id-${++seq}`,
      12345,
    );
    assert.equal(scaled.days[0]?.veg, true);
    assert.deepEqual(scaled.days[0]?.nutrition, basePlan.days[0]?.nutrition);
    assert.equal(scaled.days[0]?.meals[0]?.foods[0]?.grams, 240);
    assert.equal(scaled.fastingDay?.meals[0]?.foods[0]?.grams, 240);
    assert.equal(scaled.createdAt, 12345);
  });
});

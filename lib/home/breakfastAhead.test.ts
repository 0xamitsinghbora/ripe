import assert from "node:assert/strict";
import { test } from "node:test";
import type { DietPlan, DietPlanMeal, PlanWeekDay } from "@/shared/plans";
import { breakfastAhead } from "./breakfastAhead";

const macros = { protein: 10, fat: 5, carbs: 20 };
const meal = (name: string, mealType: DietPlanMeal["mealType"], food: string): DietPlanMeal => ({
  id: name,
  name,
  mealType,
  foods: [{ name: food, grams: 150, macros, calories: 165 }],
  totalCalories: 165,
  totalMacros: macros,
});
const day = (meals: DietPlanMeal[]): PlanWeekDay => ({ meals, totalCalories: 2000, totalMacros: { protein: 100, fat: 60, carbs: 250 } });

// Weekdays, 0 = Sunday. Tuesday has idli, Wednesday bread, the rest no breakfast.
const days = [0, 1, 2, 3, 4, 5, 6].map(() => day([meal("Dinner", "dinner", "Whole Wheat Roti / Phulka")]));
days[2] = day([meal("Idli and chutney", "breakfast", "Steamed Idli")]);
days[3] = day([meal("Toast", "breakfast", "Whole Wheat Bread")]);
const plan: DietPlan = { id: "p", createdAt: 0, days };

test("breakfastAhead: tomorrow's breakfast, with what to do tonight", () => {
  const ahead = breakfastAhead(plan, new Date(2026, 10, 30, 22));
  assert.equal(ahead?.name, "Idli and chutney");
  assert.equal(ahead.isTomorrow, true);
  assert.match(ahead.prep ?? "", /tonight$/);
});

test("breakfastAhead: after midnight it's this morning's", () => {
  const ahead = breakfastAhead(plan, new Date(2026, 11, 1, 1));
  assert.equal(ahead?.name, "Idli and chutney");
  assert.equal(ahead.isTomorrow, false);
});

test("breakfastAhead: nothing to prepare, and no breakfast at all", () => {
  assert.equal(breakfastAhead(plan, new Date(2026, 11, 1, 22))?.prep, undefined);
  assert.equal(breakfastAhead(plan, new Date(2026, 11, 2, 22)), null);
});

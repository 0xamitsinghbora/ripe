import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { memberStatus, prepMeals } from "./familyStatus";

describe("memberStatus", () => {
  it("shares percentages of the person's own targets", () => {
    const status = memberStatus({
      day: "2025-03-10",
      meals: [{ totalMacros: { calories: 600, protein: 30 } }, { totalMacros: { calories: 400, protein: 20 } }],
      targets: { calories: 2000, protein: 100 },
      waterMl: 1500,
      waterTargetMl: 3000,
      workoutDone: true,
      streakDays: 5,
    });
    assert.deepEqual(status, {
      day: "2025-03-10",
      mealsLogged: 2,
      caloriesPct: 50,
      proteinPct: 50,
      waterPct: 50,
      workoutDone: true,
      streakDays: 5,
    });
  });

  it("leaves percentages out with nothing logged or no targets", () => {
    const status = memberStatus({ day: "d", meals: [], targets: { calories: 0, protein: 0 }, workoutDone: false, streakDays: 0 });
    assert.deepEqual(status, { day: "d", mealsLogged: 0, workoutDone: false, streakDays: 0 });
  });
});

describe("prepMeals", () => {
  it("lists planned foods per meal, skipping leftovers and maps Ramzan slots", () => {
    const meals = prepMeals([
      {
        day: "2025-03-10",
        meals: [
          {
            name: "Dal Rice",
            mealType: "dinner",
            totalCalories: 500,
            foods: [
              { name: "Toor Dal", grams: 150, macros: { protein: 9, carbs: 20, fat: 3 } },
              { name: "Rice", grams: 120, macros: { protein: 3, carbs: 34, fat: 0 }, leftover: true },
            ],
          },
          { name: "Sehri", slot: "sehri", totalCalories: 300, foods: [{ name: "Oats", grams: 60, macros: { protein: 6, carbs: 36, fat: 4 } }] },
          { name: "Odd", totalCalories: 0, foods: [{ name: "Tea", grams: 100, macros: { protein: 0, carbs: 0, fat: 0 } }] },
        ],
      },
    ]);
    assert.deepEqual(meals, [
      { day: "2025-03-10", mealType: "dinner", foods: [{ name: "Toor Dal", grams: 150 }] },
      { day: "2025-03-10", mealType: "breakfast", foods: [{ name: "Oats", grams: 60 }] },
    ]);
  });
});

import {
  addNutrients,
  addScaledMacros,
  addScaledMicros,
  emptyNutrients,
  zeroMacros,
  zeroMicros,
} from "@/shared/nutrition/nutrientShape";
import { Meal } from "@/shared/domain";

export function calculateDayTotals(meals: Meal[]) {
  const totals = meals.reduce(
    (acc, meal) => ({
      macros: addScaledMacros(acc.macros, meal.totalMacros),
      micros: addScaledMicros(acc.micros, {
        ...meal.totalMicros,
        score: (meal.totalMicros?.score ?? 0) * (meal.totalMacros?.calories ?? 0),
      }),
      nutrients: meal.totalNutrients
        ? addNutrients(acc.nutrients, meal.totalNutrients)
        : acc.nutrients,
    }),
    {
      macros: zeroMacros(),
      micros: zeroMicros(),
      nutrients: emptyNutrients(),
    }
  );

  if (totals.macros.calories > 0) {
    totals.micros.score /= totals.macros.calories;
  } else {
    totals.micros.score = 0;
  }

  return totals;
}

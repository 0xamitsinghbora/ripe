import { computeMealTotals } from "@/lib/db/repositories/mealRepository";
import type { DietPlanMeal } from "@/shared/plans";
import buildPlanMealItemInput from "@/shared/nutrition/buildPlanMealItemInput";

/**
 * A plan day's totals worked out the way a logged day is: each food becomes
 * the meal item it would be logged as, then `computeMealTotals` adds them up
 * (quality score weighted by calories). So the Diet tab's cards and nutrient
 * list match what Home shows once the day is eaten.
 */
export default function planDayTotals(meals: DietPlanMeal[]) {
  const items = meals.flatMap((meal, m) =>
    meal.foods.filter((food) => food.grams > 0).map((food, f) => buildPlanMealItemInput(food, `plan-${m}-${f}`)),
  );
  return computeMealTotals(items);
}

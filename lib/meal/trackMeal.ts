import { trackMealLogged } from "@/lib/analytics";
import { getMealWithItems } from "@/lib/db/repositories/mealRepository";
import type { MealLogMethod } from "@/shared/analytics";

/**
 * Reads the persisted meal totals from MMKV and emits `meal_logged`
 * (and `first_food_log` on the user's first logged meal).
 */
export function recordMealLoggedEvent(mealId: string, method: MealLogMethod): void {
  const found = getMealWithItems(mealId);
  if (found?.meal.status !== "done") return;
  const m = found.meal.totalMacros;
  trackMealLogged({
    method,
    meal_type: found.meal.mealType,
    calories: Math.round(m?.calories ?? 0),
    protein_g: Math.round(m?.protein ?? 0),
    carbs_g: Math.round(m?.carbs ?? 0),
    fat_g: Math.round(m?.fat ?? 0),
    item_count: found.mealItems.length,
  });
}

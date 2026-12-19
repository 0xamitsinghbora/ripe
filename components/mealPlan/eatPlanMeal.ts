import { Toast } from "@/components/ui/Toast";
import { currentSlot, showMealLogged } from "@/lib/meal/mealLogged";
import { trackMealLogged } from "@/lib/analytics";
import { clearPlanMeal, markPlanMealEaten } from "@/lib/db/repositories/planLogRepository";
import { rememberPlanMealOutcome } from "@/lib/food/personal";
import type { DietPlanMeal } from "@/shared/plans";

/** Log a meal-plan meal to today's log, record food preferences, and show feedback. */
export function eatPlanMealWithFeedback(key: string, meal: DietPlanMeal): void {
  try {
    const mealId = markPlanMealEaten(key, meal);
    rememberPlanMealOutcome(
      meal.foods.map((f) => f.name),
      "eaten",
      [...(meal.flavors ?? []), ...(meal.textures ?? [])]
    );
    trackMealLogged({
      method: "plan",
      meal_type: meal.mealType,
      calories: Math.round(meal.totalCalories),
      protein_g: Math.round(meal.totalMacros?.protein ?? 0),
      carbs_g: Math.round(meal.totalMacros?.carbs ?? 0),
      fat_g: Math.round(meal.totalMacros?.fat ?? 0),
      item_count: meal.foods.length,
    });
    showMealLogged(mealId, meal.mealType ?? currentSlot(), () => {
      clearPlanMeal(key);
    });
  } catch {
    Toast.show({ text: "Couldn't log this meal. Try again.", variant: "error" });
  }
}

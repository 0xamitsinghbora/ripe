import { Toast } from "@/components/ui/Toast";
import { markPlanMealEaten } from "@/lib/db/repositories/planLogRepository";
import { rememberPlanMealOutcome } from "@/lib/food/personal";
import { haptic } from "@/lib/ui/haptics";
import type { DietPlanMeal } from "@/shared/plans";

/** Log a meal-plan meal to today's log, record food preferences, and show feedback. */
export function eatPlanMealWithFeedback(key: string, meal: DietPlanMeal): void {
  try {
    markPlanMealEaten(key, meal);
    rememberPlanMealOutcome(
      meal.foods.map((f) => f.name),
      "eaten",
      [...(meal.flavors ?? []), ...(meal.textures ?? [])]
    );
    haptic.success();
    Toast.show({ text: `${meal.name} logged to today`, variant: "success" });
  } catch {
    Toast.show({ text: "Couldn't log this meal. Try again.", variant: "error" });
  }
}

import type { TranslateFn } from "@/lib/i18n";
import { isNightShiftRollover } from "@/lib/progress/streaks";
import type { DietPlanMeal } from "@/shared/plans";

/** A planned meal's slot name: Sehri or Iftar on two-meal days, else shift-aware or default meal type, else "Meal 2". */
export default function planMealLabel(
  t: TranslateFn,
  meal: DietPlanMeal,
  index: number,
  rolloverMinutes = 0,
): string {
  if (meal.slot) return t(`mealType.${meal.slot}`);
  if (meal.mealType) {
    if (isNightShiftRollover(rolloverMinutes)) {
      return t(`mealType.shift.${meal.mealType}`);
    }
    return t(`mealType.${meal.mealType}`, undefined, meal.mealType);
  }
  return t("dietPlan.meal", { count: index + 1 });
}

import { MEAL_TYPE_LABELS, mealTypeLabel } from "@/lib/meal/mealTypes";
import type { DietPlanMeal } from "@/shared/plans";

/** A planned meal's slot name: Sehri or Iftar on two-meal days, else shift-aware or default meal type, else "Meal 2". */
export default function planMealLabel(
  meal: DietPlanMeal,
  index: number,
  rolloverMinutes = 0,
): string {
  if (meal.slot) return MEAL_TYPE_LABELS[meal.slot] ?? meal.slot;
  if (meal.mealType) return mealTypeLabel(meal.mealType, rolloverMinutes);
  return `Meal ${index + 1}`;
}

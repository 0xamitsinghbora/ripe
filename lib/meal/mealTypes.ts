import type { MealType } from "../db/types";
import { t } from "../i18n/engine";

/**
 * Selectable meal slots for manual entry, in the order shown to the user.
 *
 * `label` is the display string; `value` is what gets persisted on the meal.
 */
export type MealTypeOption = {
  value: MealType;
  label: string;
};

export const MEAL_TYPE_OPTIONS: MealTypeOption[] = [
  { value: "breakfast", label: "Breakfast" },
  { value: "lunch", label: "Lunch" },
  { value: "dinner", label: "Dinner" },
  { value: "snack", label: "Snack" },
  { value: "pre_workout", label: "Pre-Workout" },
  { value: "post_workout", label: "Post-Workout" },
];

const LABELS: Record<MealType, string> = MEAL_TYPE_OPTIONS.reduce(
  (acc, option) => {
    acc[option.value] = option.label;
    return acc;
  },
  {} as Record<MealType, string>
);

/** Human-readable, localized label for a stored meal type. */
export function mealTypeLabel(value: MealType): string {
  return t(`mealType.${value}`, undefined, LABELS[value]);
}

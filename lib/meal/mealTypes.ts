import type { MealType } from "../db/types";
import { t } from "../i18n/engine";
import { isNightShiftRollover } from "../progress/streaks";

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

const SHIFT_FALLBACKS: Partial<Record<MealType, string>> = {
  breakfast: "Meal 1 / Wake-up",
  lunch: "Mid-Shift Meal",
  dinner: "Pre-Sleep Meal",
  snack: "Shift Snack",
};

export { mealTypeForTime } from "./mealTime";

/** Human-readable, localized label for a stored meal type (adapts for night-shift rollovers, ISS-090). */
export function mealTypeLabel(value: MealType, rolloverMinutes = 0): string {
  if (isNightShiftRollover(rolloverMinutes) && value in SHIFT_FALLBACKS) {
    return t(`mealType.shift.${value}`, undefined, SHIFT_FALLBACKS[value]);
  }
  return t(`mealType.${value}`, undefined, LABELS[value]);
}

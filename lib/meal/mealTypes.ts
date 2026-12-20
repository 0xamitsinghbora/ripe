import type { MealType } from "@/shared/domain";
import { isNightShiftRollover } from "../progress/streaks";
import { formatInteger } from "@/shared/math";

/**
 * Selectable meal slots for manual entry, in the order shown to the user.
 *
 * `label` is the display string; `value` is what gets persisted on the meal.
 */
type MealTypeOption = {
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

export const MEAL_TYPE_LABELS: Record<string, string> = {
  ...Object.fromEntries(MEAL_TYPE_OPTIONS.map((o) => [o.value, o.label])),
  sehri: "Sehri",
  iftar: "Iftar",
  post_taraweeh: "Post-Taraweeh Snack",
};

const SHIFT_LABELS: Partial<Record<string, string>> = {
  breakfast: "Meal 1 / Wake-up",
  lunch: "Mid-Shift Meal",
  dinner: "Pre-Sleep Meal",
  snack: "Shift snack",
};

export { mealTypeForTime } from "./mealTime";

const MEAL_TYPE_LOOKUP: Partial<Record<string, string>> = MEAL_TYPE_LABELS;

/** Human-readable label for a stored meal type or Ramzan slot (adapts for night-shift rollovers). */
export function mealTypeLabel(value: string, rolloverMinutes = 0): string {
  const shiftLabel = isNightShiftRollover(rolloverMinutes) ? SHIFT_LABELS[value] : undefined;
  return shiftLabel ?? MEAL_TYPE_LOOKUP[value] ?? value;
}

/** Compact "420 kcal, 28 g protein" summary line for meal rows and cards. */
export function formatMealSummary(calories: number, protein: number): string {
  return `${formatInteger(calories)} kcal, ${Math.round(protein)} g protein`;
}

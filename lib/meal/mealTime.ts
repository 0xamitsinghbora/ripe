import type { MealType } from "../db/types";
import { clampDayRolloverMinutes } from "../progress/streaks";

/**
 * The meal a time of day most likely is, on Indian meal times: breakfast
 * until 11, lunch until 4, evening chai and snack until 7:30, then dinner.
 * Past midnight and before 5 counts as a (late) dinner.
 *
 * When `rolloverMinutes > 0` (night-shift schedule, ISS-090), windows rotate with
 * the waking day so post-wake meals map to `breakfast` (Meal 1), mid-shift to
 * `lunch`, and pre-sleep early-AM meals to `dinner`.
 */
export function mealTypeForTime(date: Date, rolloverMinutes = 0): MealType {
  const rawMinutes = date.getHours() * 60 + date.getMinutes();
  const offset = clampDayRolloverMinutes(rolloverMinutes);
  const minutes = (((rawMinutes - offset) % 1440) + 1440) % 1440;
  if (minutes >= 5 * 60 && minutes < 11 * 60) return "breakfast";
  if (minutes >= 11 * 60 && minutes < 16 * 60) return "lunch";
  if (minutes >= 16 * 60 && minutes < 19 * 60 + 30) return "snack";
  return "dinner";
}

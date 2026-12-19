import { isLateNight } from "@/lib/home/greeting";
import { dayOf, isLogged } from "@/lib/progress/streaks";
import type { Meal, MealType } from "@/shared/domain";
import { mealTypeForTime } from "./mealTime";

/**
 * The slot a meal logged now goes to. By the clock, except that late at night,
 * once dinner is logged, what comes next is a snack. Night-shift days keep
 * their own clock.
 */
export function slotAt(
  now: Date,
  meals: readonly Pick<Meal, "mealType" | "createdAt" | "status">[],
  rolloverMinutes = 0,
): MealType {
  const slot = mealTypeForTime(now, rolloverMinutes);
  if (slot !== "dinner" || rolloverMinutes !== 0 || !isLateNight(now)) return slot;
  const today = dayOf(now.getTime());
  return meals.some((m) => m.mealType === "dinner" && isLogged(m) && dayOf(m.createdAt) === today) ? "snack" : slot;
}

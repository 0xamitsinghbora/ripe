import { getAllMeals, getMealWithItems, logEstimatedMeal } from "@/lib/db/repositories/mealRepository";
import { getProfile } from "@/lib/db/repositories/profileRepository";
import { addSkippedDays } from "@/lib/db/repositories/skippedDaysRepository";
import { wakingDayStart } from "@/lib/progress/streaks";
import { dayRollover, type MealType } from "@/shared/domain";
import { missedDays, usualMeals } from "./comingBack";

/** When in the day a filled-in meal is placed, in minutes after the day starts. */
const SLOT_MINUTES: Record<MealType, number> = {
  breakfast: 8 * 60 + 30,
  lunch: 13 * 60,
  pre_workout: 17 * 60,
  post_workout: 19 * 60,
  snack: 17 * 60 + 30,
  dinner: 20 * 60 + 30,
};

/**
 * The coming-back screen's choice. Either way the missed days pause the
 * streak. "usual" also fills each day with the usual meal per slot, marked
 * estimated and editable; "empty" leaves them out of averages. Returns the
 * number of meals added.
 */
export function fillMissedDays(choice: "usual" | "empty", now = Date.now()): number {
  const meals = getAllMeals();
  const rollover = dayRollover(getProfile().data);
  const days = missedDays(meals, now, rollover);
  if (days.length === 0) return 0;
  addSkippedDays(days);
  if (choice === "empty") return 0;

  let added = 0;
  for (const usual of usualMeals(meals, now)) {
    const source = getMealWithItems(usual.copyFromId);
    if (!source || source.mealItems.length === 0) continue;
    const items = source.mealItems.map(({ id: _id, mealId: _mealId, ...item }) => item);
    for (const day of days) {
      const start = wakingDayStart(day, rollover);
      const clockAt = day + SLOT_MINUTES[usual.mealType] * 60_000;
      const offsetAfterWake = Math.max(30, SLOT_MINUTES[usual.mealType] - 6 * 60) * 60_000;
      logEstimatedMeal({
        // Keep distinct slot times after the waking day starts for late-rollover shift workers.
        createdAt: clockAt >= start ? clockAt : start + offsetAfterWake,
        name: usual.name,
        mealType: usual.mealType,
        items,
      });
      added += 1;
    }
  }
  return added;
}

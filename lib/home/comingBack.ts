import type { MealStatus, MealType } from "@/shared/domain";
import { DAY_MS } from "@/shared/math";
import { addLocalDays, dayOf, isLogged } from "@/lib/progress/streaks";

/** Days away before the app says "Good to see you again". */
export const COMING_BACK_AFTER_DAYS = 3;
/** How far back "your usual" looks. */
const USUAL_LOOKBACK_DAYS = 28;

type LogMeal = { id: string; status: MealStatus; createdAt: number; name?: string; mealType?: MealType; estimated?: true };

/** Whole days since the last day with a logged meal: 0 when today has one, null with none ever. */
export function daysSinceLastLog(meals: readonly LogMeal[], now: number, rolloverMinutes = 0): number | null {
  let last: number | undefined;
  for (const m of meals) {
    if (!isLogged(m) || m.estimated) continue;
    const day = dayOf(m.createdAt, rolloverMinutes);
    if (last === undefined || day > last) last = day;
  }
  if (last === undefined) return null;
  const today = dayOf(now, rolloverMinutes);
  let days = 0;
  for (let d = last; d < today; d = addLocalDays(d, 1)) days += 1;
  return days;
}

/** The days between the last log and today, both left out: the ones to fill or skip. */
export function missedDays(meals: readonly LogMeal[], now: number, rolloverMinutes = 0): number[] {
  const since = daysSinceLastLog(meals, now, rolloverMinutes);
  if (since === null || since < 2) return [];
  const today = dayOf(now, rolloverMinutes);
  return Array.from({ length: since - 1 }, (_, i) => addLocalDays(today, -(since - 1) + i));
}

/**
 * The usual meal for each slot over the last 4 weeks: the most frequent name
 * (ties go to the most recent), with the latest such meal to copy foods from.
 */
export function usualMeals(
  meals: readonly LogMeal[],
  now: number,
): { mealType: MealType; name: string; copyFromId: string }[] {
  const since = now - USUAL_LOOKBACK_DAYS * DAY_MS;
  const bySlot = new Map<MealType, Map<string, { count: number; latest: LogMeal }>>();
  for (const m of meals) {
    if (!isLogged(m) || m.estimated || !m.mealType || !m.name || m.createdAt < since) continue;
    const names = bySlot.get(m.mealType) ?? new Map<string, { count: number; latest: LogMeal }>();
    bySlot.set(m.mealType, names);
    const key = m.name.trim().toLowerCase();
    const entry = names.get(key);
    if (!entry) names.set(key, { count: 1, latest: m });
    else {
      entry.count += 1;
      if (m.createdAt > entry.latest.createdAt) entry.latest = m;
    }
  }
  const order: MealType[] = ["breakfast", "lunch", "pre_workout", "post_workout", "snack", "dinner"];
  return [...bySlot.entries()]
    .sort(([a], [b]) => order.indexOf(a) - order.indexOf(b))
    .map(([mealType, names]) => {
      const best = [...names.values()].sort((a, b) => b.count - a.count || b.latest.createdAt - a.latest.createdAt)[0];
      return { mealType, name: best.latest.name ?? "", copyFromId: best.latest.id };
    });
}

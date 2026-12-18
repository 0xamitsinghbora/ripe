import type { Meal } from "@/shared/domain";
import { clampDayRolloverMinutes, dayOf } from "@/shared/math";

export { clampDayRolloverMinutes, dayOf };

/**
 * Logging streaks: runs of consecutive local days with at least one logged
 * meal. Pure functions over the meal log, so Home, notifications and the
 * weekly report agree on the same numbers.
 */

export type Streak = {
  /** Consecutive logged days ending today, or yesterday when today is still open. */
  current: number;
  /** Longest run ever. */
  best: number;
  /** Today has a logged meal. */
  isTodayLogged: boolean;
  /** The streak is alive but ends tonight unless something is logged today. */
  isAtRisk: boolean;
};

/** Meals that count as logged: not deleted, and not a failed analysis. */
export function isLogged(meal: Pick<Meal, "status">): boolean {
  return meal.status !== "deleted" && meal.status !== "error";
}

/** Whether the user runs a non-midnight waking-day rollover (shift-work schedule). */
export function isNightShiftRollover(minutes?: number): boolean {
  return clampDayRolloverMinutes(minutes) > 0;
}

/** Exact local timestamp when the waking day identified by `day` (local midnight) begins. */
export function wakingDayStart(day: number, rolloverMinutes = 0): number {
  const offset = clampDayRolloverMinutes(rolloverMinutes);
  if (offset === 0) return day;
  const date = new Date(day);
  date.setHours(Math.floor(offset / 60), offset % 60, 0, 0);
  return date.getTime();
}

/** Exclusive end timestamp of the waking day identified by `day`. */
export function wakingDayEnd(day: number, rolloverMinutes = 0): number {
  return wakingDayStart(addLocalDays(day, 1), rolloverMinutes);
}

/** The local midnight `days` calendar days after `day` (DST-safe). */
export function addLocalDays(day: number, days: number): number {
  const date = new Date(day);
  date.setDate(date.getDate() + days);
  return date.setHours(0, 0, 0, 0);
}

/** Local midnights of every waking day with a logged meal. */
type StreakMeal = Pick<Meal, "status" | "createdAt"> & { estimated?: true };

/** Days with a meal the user logged; estimated fill-ins don't count. */
function loggedDays(meals: readonly StreakMeal[], rolloverMinutes = 0): Set<number> {
  const days = new Set<number>();
  for (const meal of meals) {
    if (isLogged(meal) && !meal.estimated) days.add(dayOf(meal.createdAt, rolloverMinutes));
  }
  return days;
}

/**
 * The streak, with `skipped` days (a paused plan, or a break the user came
 * back from) passed over: they neither count nor break it, so the streak
 * pauses instead of resetting.
 */
export function getStreak(
  meals: readonly StreakMeal[],
  now: number,
  rolloverMinutes = 0,
  skipped: ReadonlySet<number> = new Set(),
): Streak {
  const days = loggedDays(meals, rolloverMinutes);
  const today = dayOf(now, rolloverMinutes);
  const isTodayLogged = days.has(today);

  let current = 0;
  let day = isTodayLogged ? today : addLocalDays(today, -1);
  for (;;) {
    if (days.has(day)) current += 1;
    else if (!skipped.has(day)) break;
    day = addLocalDays(day, -1);
  }

  let best = 0;
  let run = 0;
  let previous: number | undefined;
  for (const d of [...days].sort((a, b) => a - b)) {
    let bridged = previous !== undefined;
    for (let gap = previous === undefined ? d : addLocalDays(previous, 1); bridged && gap < d; gap = addLocalDays(gap, 1)) {
      if (!skipped.has(gap)) bridged = false;
    }
    run = bridged ? run + 1 : 1;
    best = Math.max(best, run);
    previous = d;
  }

  return { current, best: Math.max(best, current), isTodayLogged, isAtRisk: !isTodayLogged && current > 0 };
}

/** Streak lengths worth celebrating. */
const STREAK_MILESTONES = [3, 7, 14, 30, 50, 100, 200, 365] as const;

export function isMilestone(streak: number): boolean {
  return (STREAK_MILESTONES as readonly number[]).includes(streak);
}

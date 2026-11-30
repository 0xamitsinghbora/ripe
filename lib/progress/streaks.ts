import type { Meal } from "@/lib/db/types";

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

/** Local midnight of the day `ms` falls on. */
export function dayOf(ms: number): number {
  return new Date(ms).setHours(0, 0, 0, 0);
}

/** The local midnight `days` calendar days after `day` (DST-safe). */
export function addLocalDays(day: number, days: number): number {
  const date = new Date(day);
  date.setDate(date.getDate() + days);
  return date.setHours(0, 0, 0, 0);
}

/** Local midnights of every day with a logged meal. */
export function loggedDays(meals: Pick<Meal, "status" | "createdAt">[]): Set<number> {
  const days = new Set<number>();
  for (const meal of meals) {
    if (isLogged(meal)) days.add(dayOf(meal.createdAt));
  }
  return days;
}

export function getStreak(meals: Pick<Meal, "status" | "createdAt">[], now: number): Streak {
  const days = loggedDays(meals);
  const today = dayOf(now);
  const isTodayLogged = days.has(today);

  let current = 0;
  let day = isTodayLogged ? today : addLocalDays(today, -1);
  while (days.has(day)) {
    current += 1;
    day = addLocalDays(day, -1);
  }

  let best = 0;
  let run = 0;
  let previous: number | undefined;
  for (const d of [...days].sort((a, b) => a - b)) {
    run = previous !== undefined && addLocalDays(previous, 1) === d ? run + 1 : 1;
    best = Math.max(best, run);
    previous = d;
  }

  return { current, best: Math.max(best, current), isTodayLogged, isAtRisk: !isTodayLogged && current > 0 };
}

/** Streak lengths worth celebrating. */
export const STREAK_MILESTONES = [3, 7, 14, 30, 50, 100, 200, 365] as const;

export function isMilestone(streak: number): boolean {
  return (STREAK_MILESTONES as readonly number[]).includes(streak);
}

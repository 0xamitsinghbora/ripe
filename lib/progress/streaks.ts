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

/** Default waking day starts at local midnight (`0` minutes). */
export const DEFAULT_DAY_ROLLOVER_MINUTES = 0;
/** Shift-work day rollover supports up to noon (`12 * 60 = 720` minutes after midnight). */
export const MAX_DAY_ROLLOVER_MINUTES = 12 * 60;

/** Clamps a day-rollover offset into `[0, 720]` integer minutes after midnight. */
export function clampDayRolloverMinutes(minutes?: number): number {
  if (typeof minutes !== "number" || !Number.isFinite(minutes)) return DEFAULT_DAY_ROLLOVER_MINUTES;
  return Math.max(0, Math.min(MAX_DAY_ROLLOVER_MINUTES, Math.round(minutes)));
}

/** Whether the user runs a non-midnight waking-day rollover (shift-work schedule). */
export function isNightShiftRollover(minutes?: number): boolean {
  return clampDayRolloverMinutes(minutes) > 0;
}

/** Local midnight of the waking day `ms` falls on (`rolloverMinutes` shifts midnight later, e.g. 360 = 06:00 AM). */
export function dayOf(ms: number, rolloverMinutes = 0): number {
  const offset = clampDayRolloverMinutes(rolloverMinutes);
  return new Date(ms - offset * 60_000).setHours(0, 0, 0, 0);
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
export function loggedDays(meals: Pick<Meal, "status" | "createdAt">[], rolloverMinutes = 0): Set<number> {
  const days = new Set<number>();
  for (const meal of meals) {
    if (isLogged(meal)) days.add(dayOf(meal.createdAt, rolloverMinutes));
  }
  return days;
}

export function getStreak(meals: Pick<Meal, "status" | "createdAt">[], now: number, rolloverMinutes = 0): Streak {
  const days = loggedDays(meals, rolloverMinutes);
  const today = dayOf(now, rolloverMinutes);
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

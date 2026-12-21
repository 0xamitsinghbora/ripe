/**
 * Day-by-day changes to the calorie target. The profile holds one daily
 * target; these move calories between days without changing it: trimming
 * the next days after a big meal, banking for a festival, or a paused plan
 * that eats at maintenance.
 *
 * Days are local-midnight timestamps, as `dayOf` in ../math gives them.
 */

export type DayAdjustmentReason = "craving_trim" | "festival_bank" | "festival_day";

export type DayAdjustment = {
  /** Groups the days one action made, so Undo removes them together. */
  id: string;
  /** Local midnight of the day it applies to. */
  day: number;
  /** Calories added (positive) or trimmed (negative). */
  kcal: number;
  reason: DayAdjustmentReason;
};

/** A paused plan: from `from` until the day before `until`, the target is maintenance. */
export type PlanPause = {
  from: number;
  /** The day the plan restarts (exclusive). */
  until: number;
  reason: PauseReason;
  /** Calories that hold weight steady, set when the pause began. */
  maintenanceKcal: number;
};

export const PAUSE_REASONS = ["unwell", "travelling", "festival", "busy", "other"] as const;
export type PauseReason = (typeof PAUSE_REASONS)[number];

/** Local midnight `n` days after `day`; safe across daylight-saving changes. */
export function addDays(day: number, n: number): number {
  const d = new Date(day);
  d.setDate(d.getDate() + n);
  return d.setHours(0, 0, 0, 0);
}

export function isPaused(pause: PlanPause | undefined, day: number): pause is PlanPause {
  return pause !== undefined && day >= pause.from && day < pause.until;
}

/** Weekend banking: kcal held back each day Monday to Friday. */
export const BANK_PER_WEEKDAY = 150;

/** What each weekday gives up for Saturday: 150, or as much as the floor leaves room for. */
export function weekdayHoldKcal(base: number, floor: number): number {
  return Math.min(BANK_PER_WEEKDAY, Math.max(0, Math.round(base - floor)));
}

/**
 * What weekend banking moves on one day: up to 150 off Monday to Friday, and
 * the five days' sum on Saturday. A target near the floor banks less, so no
 * weekday drops under it and the week still adds up.
 */
export function weekendBankKcal(day: number, base: number, floor: number): number {
  const weekday = new Date(day).getDay();
  const held = weekdayHoldKcal(base, floor);
  if (weekday >= 1 && weekday <= 5) return held === 0 ? 0 : -held;
  return weekday === 6 ? held * 5 : 0;
}

/**
 * The calorie target for one day: maintenance while paused, otherwise the
 * profile target plus that day's adjustments, never below the safety floor.
 */
export function dayCalorieTarget(input: {
  base: number;
  day: number;
  adjustments: readonly DayAdjustment[];
  floor: number;
  pause?: PlanPause;
  /** The user saves calories on weekdays for Saturday. */
  weekendBanking?: boolean;
}): number {
  if (isPaused(input.pause, input.day)) return Math.round(input.pause.maintenanceKcal);
  const banked = input.weekendBanking ? weekendBankKcal(input.day, input.base, input.floor) : 0;
  const delta = banked + input.adjustments.filter((a) => a.day === input.day).reduce((sum, a) => sum + a.kcal, 0);
  return Math.round(Math.max(input.floor, input.base + delta));
}

/** At most this many kcal are trimmed from one day after a big meal. */
export const MAX_TRIM_PER_DAY = 150;
/** Nor more than this share of the day's target. */
const MAX_TRIM_SHARE = 0.1;
/** Trims spread over at most this many following days. */
const MAX_TRIM_DAYS = 3;

/**
 * Spreads a big meal's extra calories over the next few days as small trims
 * ("we'll trim tomorrow by 150"). Each day loses at most 150 kcal or 10% of
 * its target and never drops under the floor. Whatever does not fit in three
 * days is let go: one big dinner should not cost a week.
 */
export function spreadExtraCalories(input: {
  id: string;
  extraKcal: number;
  /** The day of the big meal; trims start the day after. */
  day: number;
  base: number;
  floor: number;
  existing?: readonly DayAdjustment[];
  pause?: PlanPause;
  weekendBanking?: boolean;
}): DayAdjustment[] {
  let left = Math.round(input.extraKcal);
  const out: DayAdjustment[] = [];
  for (let i = 1; i <= MAX_TRIM_DAYS && left > 0; i++) {
    const day = addDays(input.day, i);
    if (isPaused(input.pause, day)) continue;
    const current = dayCalorieTarget({
      base: input.base,
      day,
      adjustments: input.existing ?? [],
      floor: input.floor,
      weekendBanking: input.weekendBanking,
    });
    const room = Math.max(0, current - input.floor);
    const maxShare = Math.round(current * MAX_TRIM_SHARE);
    const trim = Math.min(left, MAX_TRIM_PER_DAY, maxShare, room);
    if (trim <= 0) continue;
    out.push({ id: input.id, day, kcal: -trim, reason: "craving_trim" });
    left -= trim;
  }
  return out;
}

/** Drops adjustments for days before `today`, which no longer matter. */
export function pruneAdjustments(adjustments: readonly DayAdjustment[], today: number): DayAdjustment[] {
  return adjustments.filter((a) => a.day >= today);
}

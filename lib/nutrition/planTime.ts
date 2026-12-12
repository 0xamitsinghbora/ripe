import type { ProfileData } from "@/lib/db/types";
import type { TranslateFn } from "@/lib/i18n/types";

const WEEKS_PER_MONTH = 4.345;
/** Real progress runs a little ahead of a plan or, more often, behind it. */
export const PLAN_RANGE = { early: 0.9, late: 1.2 };
/** Body fat half-range, points, that PLAN_RANGE already allows for: a tape. */
const KNOWN_SPREAD = 3;
/** Extra lateness per point of body fat we're unsure of. */
const LATE_PER_POINT = 0.05;
/** Extra lateness while the weight is a memory, not a weigh-in. */
const REMEMBERED_WEIGHT = 0.1;

/**
 * How early or late the plan may land. The less we know about the body
 * (`spread`, half the body fat range), the wider.
 */
export function getPlanRange(spread = KNOWN_SPREAD, isWeighed = true) {
  const extra =
    Math.max(0, spread - KNOWN_SPREAD) * LATE_PER_POINT + (isWeighed ? 0 : REMEMBERED_WEIGHT);
  return { early: PLAN_RANGE.early - extra / 2, late: PLAN_RANGE.late + extra };
}

/**
 * The plan's length as shown: whole months from 9 weeks on, else weeks. The
 * written range and the calendar dates both come from this, so they agree.
 */
export function getPlanTimeRange(
  weeks: number,
  spread?: number,
  isWeighed?: boolean,
): { low: number; high: number; unit: "months" | "weeks" } {
  const range = getPlanRange(spread, isWeighed);
  const inMonths = weeks >= 9;
  const size = inMonths ? WEEKS_PER_MONTH : 1;
  const low = Math.max(1, Math.round((weeks * range.early) / size));
  const high = Math.max(low, Math.round((weeks * range.late) / size));
  return { low, high, unit: inMonths ? "months" : "weeks" };
}

/** "5–7 months"; undefined when there is no telling. */
export function formatPlanTime(
  t: TranslateFn,
  weeks: number | undefined,
  spread?: number,
  isWeighed?: boolean,
): string | undefined {
  if (weeks === undefined) return undefined;
  const { low, high, unit } = getPlanTimeRange(weeks, spread, isWeighed);
  const inMonths = unit === "months";
  if (low === high) return t(inMonths ? "twinGoal.months" : "twinGoal.weeks", { count: low });
  return t(inMonths ? "twinGoal.monthsRange" : "twinGoal.weeksRange", { low, high });
}

/**
 * The calendar dates `count` months or weeks from `now`: months are added as
 * calendar months, matching how "8–12 months" reads.
 */
export function addPlanTime(now: number, count: number, unit: "months" | "weeks"): number {
  const date = new Date(now);
  if (unit === "weeks") return now + count * 7 * 24 * 60 * 60 * 1000;
  const day = date.getDate();
  date.setDate(1);
  date.setMonth(date.getMonth() + count);
  // 31 Jan + 1 month is the end of February, not 3 March.
  const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  date.setDate(Math.min(day, lastDay));
  return date.getTime();
}

const WEEK = 7 * 24 * 60 * 60 * 1000;

/** When the plan expects to reach the goal body; undefined when there is no telling. */
export function getArrival(data: Pick<ProfileData, "phases" | "phaseStartedAt">): number | undefined {
  const { phases, phaseStartedAt } = data;
  if (!phases?.length || phaseStartedAt === undefined) return undefined;
  let weeks = 0;
  for (const phase of phases) {
    if (phase.weeks === undefined) return undefined;
    weeks += phase.weeks;
  }
  return phaseStartedAt + weeks * WEEK;
}

/**
 * Expected weight on a date, walking the phases at their planned pace.
 * Undefined when a phase has no length; the goal weight once past the end.
 */
export function weightOnDate(
  data: Pick<ProfileData, "weight" | "phases">,
  start: number,
  date: number,
): number | undefined {
  const phases = data.phases ?? [];
  let weeksLeft = Math.max(0, (date - start) / WEEK);
  let weight = data.weight;
  for (const phase of phases) {
    if (phase.weeks === undefined) return undefined;
    if (weeksLeft < phase.weeks) {
      return weight + ((phase.targetWeight - weight) * weeksLeft) / phase.weeks;
    }
    weeksLeft -= phase.weeks;
    weight = phase.targetWeight;
  }
  return weight;
}

/** How far ahead the big-day wheel goes, months. */
const MONTHS_AHEAD = 25;

/**
 * The first of each month from this month on: the earliest the day could be,
 * so the plan never promises more than it can. This month's first is already
 * past, so it starts tomorrow instead (December is wedding season, and an
 * event three weeks away still counts).
 */
export function upcomingMonths(now: number): number[] {
  const today = new Date(now);
  const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1).getTime();
  const months = Array.from({ length: MONTHS_AHEAD }, (_, i) =>
    Math.max(tomorrow, new Date(today.getFullYear(), today.getMonth() + i, 1).getTime()),
  );
  // On a month's last day, tomorrow is already next month.
  return [...new Set(months)];
}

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

/** "5–7 months"; undefined when there is no telling. */
export function formatPlanTime(
  t: TranslateFn,
  weeks: number | undefined,
  spread?: number,
  isWeighed?: boolean,
): string | undefined {
  if (weeks === undefined) return undefined;
  const range = getPlanRange(spread, isWeighed);
  const inMonths = weeks >= 9;
  const unit = inMonths ? WEEKS_PER_MONTH : 1;
  const low = Math.max(1, Math.round((weeks * range.early) / unit));
  const high = Math.max(low, Math.round((weeks * range.late) / unit));
  if (low === high) return t(inMonths ? "twinGoal.months" : "twinGoal.weeks", { count: low });
  return t(inMonths ? "twinGoal.monthsRange" : "twinGoal.weeksRange", { low, high });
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

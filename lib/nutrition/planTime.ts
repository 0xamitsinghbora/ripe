import type { TranslateFn } from "@/lib/i18n/types";

const WEEKS_PER_MONTH = 4.345;
/** Real progress runs a little ahead of a plan or, more often, behind it. */
export const PLAN_RANGE = { early: 0.9, late: 1.2 };

/** "5–7 months"; undefined when there is no telling. */
export function formatPlanTime(t: TranslateFn, weeks: number | undefined): string | undefined {
  if (weeks === undefined) return undefined;
  const inMonths = weeks >= 9;
  const unit = inMonths ? WEEKS_PER_MONTH : 1;
  const low = Math.max(1, Math.round((weeks * PLAN_RANGE.early) / unit));
  const high = Math.max(low, Math.round((weeks * PLAN_RANGE.late) / unit));
  if (low === high) return t(inMonths ? "twinGoal.months" : "twinGoal.weeks", { count: low });
  return t(inMonths ? "twinGoal.monthsRange" : "twinGoal.weeksRange", { low, high });
}

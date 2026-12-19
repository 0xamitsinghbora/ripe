import type { WeeklyReport } from "./weeklyReport";

/** Less than this is water and salt, not a change. */
const STEADY_KG = 0.2;
/** Fewer logged days than this say too little. */
const ENOUGH_DAYS = 3;

/** The week in a few words. `weight` writes kilograms in the user's unit. */
export function weeklyHeadline(
  report: Pick<WeeklyReport, "daysLogged" | "weightChangeKg">,
  weight: (kg: number) => string,
): string {
  if (report.daysLogged < ENOUGH_DAYS) return "Not enough logs to sum up yet";
  const change = report.weightChangeKg;
  if (change === undefined || Math.abs(change) < STEADY_KG) return "A steady week";
  return change < 0 ? `A steady week, down ${weight(-change)}` : `Up ${weight(change)} this week`;
}

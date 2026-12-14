import type { WeeklyCheckInSummary } from "../domain";

/** Deterministic offline/fallback check-in narrative strictly preserving numbers. */
export function formatCheckInFallbackNarrative(summary: WeeklyCheckInSummary): string {
  if (summary.status === "insufficient_data") {
    return `Holding your daily target steady at ${summary.new_daily_targets.kcal} kcal (${summary.new_daily_targets.protein_g}g protein) while more weigh-in and food log data comes in. Keep logging consistently for an accurate metabolism read.`;
  }
  const shift =
    summary.delta_tdee === 0
      ? "held steady"
      : summary.delta_tdee > 0
        ? `increased by +${summary.delta_tdee} kcal`
        : `adjusted by ${summary.delta_tdee} kcal`;
  return `Your smoothed trend weight is ${summary.trend_weight_kg} kg (${summary.weekly_rate_kg} kg/wk vs ${summary.goal_rate_kg} kg/wk goal). Your estimated burn ${shift} from ${summary.previous_tdee} to ${summary.new_tdee} kcal, setting your daily target to ${summary.new_daily_targets.kcal} kcal (${summary.new_daily_targets.protein_g}g protein).`;
}

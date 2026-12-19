import type { WeeklyCheckInSummary, WeightUnit } from "../domain";
import { kgToLbs, round1 } from "../math";

const rateInLbs = (kg: number) => Math.round(kgToLbs(kg) * 100) / 100;

/** The check-in numbers for the model to explain, with weights in the unit the person uses. */
export function checkInFacts(summary: WeeklyCheckInSummary, unit: WeightUnit): object {
  if (unit === "kg") return summary;
  const { trend_weight_kg, weekly_rate_kg, goal_rate_kg, ...rest } = summary;
  return {
    ...rest,
    ...(trend_weight_kg === undefined ? {} : { trend_weight_lbs: round1(kgToLbs(trend_weight_kg)) }),
    ...(weekly_rate_kg === undefined ? {} : { weekly_rate_lbs: rateInLbs(weekly_rate_kg) }),
    goal_rate_lbs: rateInLbs(goal_rate_kg),
  };
}

/** Deterministic offline/fallback check-in narrative strictly preserving numbers. */
export function formatCheckInFallbackNarrative(summary: WeeklyCheckInSummary, unit: WeightUnit = "kg"): string {
  if (summary.status === "insufficient_data") {
    return `Holding your daily target steady at ${summary.new_daily_targets.kcal} kcal (${summary.new_daily_targets.protein_g}g protein) while more weigh-in and food log data comes in. Keep logging consistently for an accurate metabolism read.`;
  }
  const shift =
    summary.delta_tdee === 0
      ? "held steady"
      : summary.delta_tdee > 0
        ? `increased by +${summary.delta_tdee} kcal`
        : `adjusted by ${summary.delta_tdee} kcal`;
  const isLbs = unit === "lbs";
  const trend = isLbs ? round1(kgToLbs(summary.trend_weight_kg)) : summary.trend_weight_kg;
  const rate = isLbs ? rateInLbs(summary.weekly_rate_kg) : summary.weekly_rate_kg;
  const goal = isLbs ? rateInLbs(summary.goal_rate_kg) : summary.goal_rate_kg;
  return `Your smoothed trend weight is ${trend} ${unit} (${rate} ${unit}/wk vs ${goal} ${unit}/wk goal). Your estimated burn ${shift} from ${summary.previous_tdee} to ${summary.new_tdee} kcal, setting your daily target to ${summary.new_daily_targets.kcal} kcal (${summary.new_daily_targets.protein_g}g protein).`;
}

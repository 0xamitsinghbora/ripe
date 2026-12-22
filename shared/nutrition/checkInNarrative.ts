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

/** "going down 0.32 kg a week", "going up 0.1 kg a week" or "holding steady". */
function rateText(rate: number, unit: WeightUnit): string {
  if (rate === 0) return "holding steady";
  return `going ${rate < 0 ? "down" : "up"} ${Math.abs(rate)} ${unit} a week`;
}

/** The check-in in plain words, for when there is no model to write it. Uses the numbers as they are. */
export function formatCheckInFallbackNarrative(summary: WeeklyCheckInSummary, unit: WeightUnit = "kg"): string {
  const { kcal, protein_g } = summary.new_daily_targets;
  if (summary.status === "insufficient_data") {
    if (summary.reason === "needs_more_span") {
      return `Your target stays at ${kcal} kcal and ${protein_g} g protein a day. Keep logging a few more days so we have a full span of steady weigh-ins.`;
    }
    return `Your target stays at ${kcal} kcal and ${protein_g} g protein a day. Weigh in and log your meals on most days, and we can fit it to you.`;
  }
  const isLbs = unit === "lbs";
  const trend = isLbs ? round1(kgToLbs(summary.trend_weight_kg)) : summary.trend_weight_kg;
  const rate = isLbs ? rateInLbs(summary.weekly_rate_kg) : summary.weekly_rate_kg;
  const goal = isLbs ? rateInLbs(summary.goal_rate_kg) : summary.goal_rate_kg;
  const change = summary.delta_tdee;
  const burn =
    change === 0
      ? `Your body still uses about ${summary.new_tdee} kcal a day`
      : `Your body uses about ${summary.new_tdee} kcal a day, ${Math.abs(change)} ${change < 0 ? "less" : "more"} than we thought`;
  return `You weigh about ${trend} ${unit}, ${rateText(rate, unit)}. Your plan is ${rateText(goal, unit)}. ${burn}, so your target is ${kcal} kcal and ${protein_g} g protein a day.`;
}

/** The card's title. With too little to go on nothing changed, so it never says "updated". */
export function heldCheckInTitle(summary: WeeklyCheckInSummary): string {
  if (summary.status !== "insufficient_data") return "Your plan was updated";
  switch (summary.reason) {
    case "low_weigh_ins":
    case "no_recent_weight":
      return "A few more weigh-ins needed";
    case "needs_more_span":
      return "Still gathering your trend";
    case "low_log_coverage":
      return "A few more logged days needed";
    default:
      return "Your target stays the same";
  }
}

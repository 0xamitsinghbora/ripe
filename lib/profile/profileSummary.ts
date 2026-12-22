import { differenceInCalendarDays } from "date-fns";
import type { MeasurementSystem, Profile, ProfileData } from "@/shared/domain";
import { round1 } from "@/shared/math";
import buildNutritionInputs from "@/shared/nutrition/buildNutritionInputs";
import { computeEnergy } from "@/shared/nutrition/computeNutritionTargets";
import { getArrival } from "@/shared/nutrition/planTime";
import { formatSavedWaist, savedWaist } from "@/lib/body/startMeasurements";
import { displayedWeeklyRateKg } from "@/lib/nutrition/goalDisplay";
import { formatWeight } from "@/lib/units/localization";

/** Less than this is a scale's noise, kg. */
const NO_CHANGE_KG = 0.1;

const PACE_WORDS: Record<NonNullable<ProfileData["pace"]>, string> = {
  slow: "gentle",
  standard: "steady",
  fast: "faster",
};

const shortDay = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" });
const shortMonth = new Intl.DateTimeFormat("en-IN", { month: "short" });
const monthName = new Intl.DateTimeFormat("en-IN", { month: "long" });

/** "April"; with the year when it isn't this one. */
export function monthLabel(at: number, now: number): string {
  const date = new Date(at);
  const month = monthName.format(date);
  return date.getFullYear() === new Date(now).getFullYear() ? month : `${month} ${date.getFullYear()}`;
}

/** "Aug"; with the year when it isn't this one. */
export function shortMonthLabel(at: number, now: number): string {
  const date = new Date(at);
  const month = shortMonth.format(date);
  return date.getFullYear() === new Date(now).getFullYear() ? month : `${month} ${date.getFullYear()}`;
}

/** "Losing 0.5 kg a week · day 18": what the plan is doing, and since when. */
export function profileSubtitle(profile: Profile, now: number): string {
  const { data, targetHistory, targets } = profile;
  if (!data) return "Set up your plan to see your targets";
  const isMoving = data.goalReachedAt === undefined && data.goal !== "maintain" && data.weightChangeRate > 0;
  const maintenance = computeEnergy(buildNutritionInputs(data, now)).maintenance;
  const shownRateKg = displayedWeeklyRateKg(data.weightChangeRate, targets.calories - maintenance);
  const rate = formatWeight(shownRateKg, data.measurementSystem, true);
  const doing = isMoving ? `${data.goal === "lose" ? "Losing" : "Gaining"} ${rate} a week` : "Keeping your weight";
  // The first target was set the day the plan was made; a phase starts later.
  const starts = [targetHistory?.at(0)?.at, data.phaseStartedAt].filter((at) => at !== undefined);
  if (starts.length === 0) return doing;
  return `${doing} · day ${Math.max(0, differenceInCalendarDays(now, Math.min(...starts))) + 1}`;
}

/** "68 kg by April · steady pace"; "Keep 77 kg" with nowhere to go. */
export function goalSummary(data: ProfileData, now: number): string {
  const system = data.measurementSystem;
  const goalKg = data.phases?.at(-1)?.targetWeight ?? data.targetWeight;
  if (data.goalReachedAt !== undefined || data.goal === "maintain") {
    return `Keep ${formatWeight(data.maintainAroundKg ?? data.weight, system)}`;
  }
  const arrival = getArrival(data);
  const by = arrival !== undefined && arrival > now ? ` by ${monthLabel(arrival, now)}` : "";
  return [`${formatWeight(goalKg, system)}${by}`, data.pace ? `${PACE_WORDS[data.pace]} pace` : undefined]
    .filter(Boolean)
    .join(" · ");
}

/** "77.0 kg · waist 83 cm". */
export function bodySummary(data: ProfileData, trendKg: number | undefined): string {
  const weight = formatWeight(trendKg ?? data.weight, data.measurementSystem, true);
  const waist = savedWaist(data);
  return waist === undefined
    ? weight
    : `${weight} · waist ${formatSavedWaist(waist, data.measurementSystem)}`;
}

/** "−3.4 kg since 1 Dec". */
export function changeSummary(
  first: { at: number; kg: number } | undefined,
  nowKg: number | undefined,
  system: MeasurementSystem | undefined,
): string {
  if (!first || nowKg === undefined) return "Log another weigh-in to start the line";
  const change = round1(nowKg - first.kg);
  const since = shortDay.format(first.at);
  if (Math.abs(change) < NO_CHANGE_KG) return `No change since ${since}`;
  return `${change < 0 ? "−" : "+"}${formatWeight(Math.abs(change), system, true)} since ${since}`;
}

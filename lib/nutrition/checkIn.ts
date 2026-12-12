import { planAgain } from "@/lib/body/replan";
import { CYCLE_SPAN_DAYS } from "@/lib/body/cycle";
import { hasLifestyleConditions, isProtected } from "@/lib/body/safety";
import type { Profile, ProfileData, Targets, WeeklyCheckInSummary } from "@/lib/db/types";
import assessBody from "@/lib/body/assessBody";
import { getLossRate, lossRateAlong, simulateWeeks, UNDERWEIGHT_BMI } from "./bodyProjection";
import buildNutritionInputs, { isSameActivity } from "./buildNutritionInputs";
import computeBmr from "./computeBmr";
import { computeCalorieTargetWithMeta, kcalPerKg } from "./computeCalorieTarget";
import computeNutritionTargets, { computeEnergy } from "./computeNutritionTargets";
import { syncJourney } from "./checkpoints";
import getAge from "../utils/getAge";
import { getArrival } from "./planTime";
import { dayOf } from "@/lib/progress/streaks";

/**
 * Keeps a plan honest: reads the weight log and the food log, learns what this
 * body really burns, and moves the targets and the phase along by itself until
 * the goal is reached.
 */

export type WeighIn = { at: number; kg: number };
/**
 * Calories eaten on one day; `day` is its local midnight. `incomplete`: the
 * user said the day wasn't fully logged, so it says nothing about intake.
 */
export type DayIntake = { day: number; kcal: number; incomplete?: boolean };

const DAY = 24 * 60 * 60 * 1000;
const WEEK = 7 * DAY;

/** Without a weigh-in this recent there is no today's weight. */
const TREND_DAYS = 7;
/** Spec EMA smoothing factor: W_trend,t = 0.12 * W_raw,t + 0.88 * W_trend,t-1 (ISS-076). */
export const TREND_SMOOTHING = 0.12;
/** After a gap this long the trend starts again from the next weigh-in. */
const TREND_RESTART_DAYS = 14;
/** Cold-start hold: ignore Week 1-2 water fluctuations during Days 1-13 (ISS-076). */
export const COLD_START_DAYS = 14;
/** Days with a weigh-in, out of the last seven, before anything moves. */
export const MIN_READINGS = 3;
/** Arriving well before the timeline takes more proof: it may be water. */
const EARLY_READINGS = 5;
const EARLY_SHARE = 0.75;
/** Leave people alone this long between weigh-in reminders. */
const REMIND_EVERY = 2 * DAY;
/** Default rolling back-calculation window (N = 14 days; 21 when water-day/high variance). */
const MIN_SPAN_DAYS = 14;
const HIGH_VARIANCE_SPAN_DAYS = 21;
const HIGH_VARIANCE_STD_DEV_KG = 0.65;
/** Complete-log threshold in the rolling window below which TDEE holds steady (ISS-076). */
export const MIN_LOG_COVERAGE = 0.7;
/** A day under this share of current TDEE was probably not fully logged. */
const FULL_DAY_SHARE = 0.5;
/** Spec damped TDEE learning rate (beta = 0.25) and +-150 kcal/week clamp (ISS-076). */
export const TDEE_BETA = 0.25;
export const MAX_WEEKLY_TDEE_DELTA = 150;
/** Safety bounds on cumulative deviation from Mifflin-St Jeor prediction. */
const MAX_CORRECTION = 0.25;
/** Weigh-ins this far from the rest are typos. */
const OUTLIER_SHARE = 0.06;

const ARRIVAL_KG = 0.2;
const MIN_KCAL_CHANGE = 40;
const MIN_KG_CHANGE = 2;
/** A goal date that moves less than this isn't news. */
const MIN_ARRIVAL_CHANGE = WEEK;

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

/** Different waking days with a weigh-in in the last week. */
export function countReadings(weighIns: WeighIn[], now: number, rolloverMinutes = 0): number {
  const recent = weighIns.filter((w) => w.at <= now && now - w.at <= TREND_DAYS * DAY);
  return new Set(recent.map((w) => dayOf(w.at, rolloverMinutes))).size;
}

export type TrendWeightSeries = {
  byDay: Map<number, number>;
  firstDay: number;
  latestDay: number;
  latestTrend: number;
};

/**
 * Daily EMA trend weight series (alpha = 0.12) with missing-day carry-forward
 * (`W_trend,t = W_trend,t-1`) and restart after long gaps (> 14 days).
 */
export function getTrendWeightSeries(
  weighIns: WeighIn[],
  now: number,
  rolloverMinutes = 0,
): TrendWeightSeries | undefined {
  const past = weighIns.filter((w) => w.at <= now);
  if (!past.some((w) => now - w.at <= TREND_DAYS * DAY)) return undefined;

  const grouped = new Map<number, number[]>();
  for (const w of past) {
    const day = dayOf(w.at, rolloverMinutes);
    grouped.set(day, [...(grouped.get(day) ?? []), w.kg]);
  }
  const rawDays = [...grouped]
    .map(([day, kgs]) => ({ day, kg: kgs.reduce((a, b) => a + b, 0) / kgs.length }))
    .sort((a, b) => a.day - b.day);
  // Drop obvious scale/entry typos relative to nearby median before computing segment starts.
  const allMedian = rawDays.length >= 3 ? median(rawDays.map((d) => d.kg)) : undefined;
  const days =
    allMedian === undefined
      ? rawDays
      : rawDays.filter((d) => Math.abs(d.kg - allMedian) <= allMedian * OUTLIER_SHARE * 2.5);

  const byDay = new Map<number, number>();
  let trend: number | undefined;
  let segmentFirstDay = 0;
  let lastValidDay: number | undefined;
  let count = 0;

  days.forEach(({ day, kg }, i) => {
    const gap = lastValidDay === undefined ? 0 : Math.round((day - lastValidDay) / DAY);
    if (trend === undefined || gap > TREND_RESTART_DAYS) {
      byDay.clear();
      trend = median(days.slice(i, i + 3).map((d) => d.kg));
      segmentFirstDay = day;
      lastValidDay = undefined;
      count = 0;
    }
    if (Math.abs(kg - trend) > trend * OUTLIER_SHARE) return;
    count++;
    if (lastValidDay === undefined) {
      // Initial reading sets the seed, or nudges immediately if day 0 was noisy vs 3-day median.
      trend = TREND_SMOOTHING * kg + (1 - TREND_SMOOTHING) * trend;
      byDay.set(day, trend);
    } else {
      for (let carry = lastValidDay + DAY; carry < day; carry += DAY) {
        byDay.set(carry, trend);
      }
      trend = TREND_SMOOTHING * kg + (1 - TREND_SMOOTHING) * trend;
      byDay.set(day, trend);
    }
    lastValidDay = day;
  });

  if (count === 0 || trend === undefined || lastValidDay === undefined) return undefined;
  const today = dayOf(now, rolloverMinutes);
  for (let carry = lastValidDay + DAY; carry <= today; carry += DAY) {
    byDay.set(carry, trend);
  }
  return {
    byDay,
    firstDay: segmentFirstDay,
    latestDay: lastValidDay,
    latestTrend: trend,
  };
}

/** Today's EMA weight (alpha = 0.12) with day-to-day water/salt noise smoothed
 * out and missing days carried forward. Undefined without a recent weigh-in.
 */
export function getTrendWeight(weighIns: WeighIn[], now: number, rolloverMinutes = 0): number | undefined {
  return getTrendWeightSeries(weighIns, now, rolloverMinutes)?.latestTrend;
}

/** True when recent scale weigh-ins fluctuate strongly around the smoothed EMA trend (`stdDev >= 0.65 kg`). */
export function hasHighWeightVariance(
  series: TrendWeightSeries,
  weighIns: WeighIn[],
  rolloverMinutes = 0,
): boolean {
  const cutoffDay = series.latestDay - HIGH_VARIANCE_SPAN_DAYS * DAY;
  const residuals: number[] = [];
  for (const w of weighIns) {
    const d = dayOf(w.at, rolloverMinutes);
    if (d < cutoffDay || d > series.latestDay) continue;
    const trend = series.byDay.get(d);
    if (trend === undefined) continue;
    const diff = w.kg - trend;
    if (Math.abs(diff) <= trend * OUTLIER_SHARE) residuals.push(diff);
  }
  if (residuals.length < 5) return false;
  const mean = residuals.reduce((s, v) => s + v, 0) / residuals.length;
  const variance = residuals.reduce((s, v) => s + (v - mean) ** 2, 0) / residuals.length;
  return Math.sqrt(variance) >= HIGH_VARIANCE_STD_DEV_KG;
}

export type AdaptiveTdeeEvaluation = {
  status: "calibrated" | "insufficient_data";
  reason?: "cold_start" | "low_weigh_ins" | "low_log_coverage" | "no_recent_weight";
  previousTdee: number;
  newTdee: number;
  deltaTdee: number;
  energyFactor?: number;
  trendWeight?: number;
  weeklyRateKg?: number;
  validLogCoverage?: number;
};

/**
 * Adaptive TDEE evaluation (ISS-076):
 * - Cold start: Days 1-13 held steady (`phaseStartedAt`)
 * - Requires >= 3 weigh-ins in the last 7 days
 * - Rolling N = 14 day (or 21 day) EMA back-calculation
 * - Requires >= 70% complete food logs (>= 50% of current TDEE) in the N-day window
 * - Applies beta = 0.25 damping clamped to +-150 kcal/week
 */
export function evaluateAdaptiveTdee(params: {
  data: ProfileData;
  weighIns: WeighIn[];
  intake: DayIntake[];
  targetHistory?: TargetHistory;
  now: number;
  /** When the burn last moved; with none, a full week's step (+-150 kcal) is allowed. */
  lastUpdate?: number;
  /** Rolling window span (14 days default, 21 with water-day filtering or high weight variance). */
  minSpanDays?: number;
  /** Custom waking-day rollover minutes after midnight (ISS-090). */
  rolloverMinutes?: number;
  /** Days since phase start before adapting TDEE (default 14; 21 for clinical borderline). */
  coldStartDays?: number;
}): AdaptiveTdeeEvaluation {
  const {
    data,
    intake,
    now,
    lastUpdate,
    rolloverMinutes = data.dayRolloverMinutes ?? 0,
    coldStartDays = hasLifestyleConditions(data) ? 21 : COLD_START_DAYS,
  } = params;

  const phaseStart = data.phaseStartedAt ?? 0;
  const phaseWeighIns = params.weighIns.filter((w) => w.at >= phaseStart && w.at <= now);
  const series = getTrendWeightSeries(phaseWeighIns, now, rolloverMinutes);
  const baseWeight = series?.latestTrend ?? data.weight;
  const activeFactor = data.energyFactor && isSameActivity(data.energyFactor, data) ? data.energyFactor.value : 1;
  const formulaAtWeight = computeEnergy({
    ...buildNutritionInputs({ ...data, weight: baseWeight }),
    energyFactor: 1,
  }).maintenance;
  const previousTdee = formulaAtWeight * activeFactor;

  if (!series) {
    return {
      status: "insufficient_data",
      reason: "no_recent_weight",
      previousTdee: Math.round(previousTdee),
      newTdee: Math.round(previousTdee),
      deltaTdee: 0,
    };
  }

  if (data.phaseStartedAt !== undefined && now - data.phaseStartedAt < coldStartDays * DAY) {
    return {
      status: "insufficient_data",
      reason: "cold_start",
      previousTdee: Math.round(previousTdee),
      newTdee: Math.round(previousTdee),
      deltaTdee: 0,
      trendWeight: series.latestTrend,
    };
  }

  if (countReadings(phaseWeighIns, now, rolloverMinutes) < MIN_READINGS) {
    return {
      status: "insufficient_data",
      reason: "low_weigh_ins",
      previousTdee: Math.round(previousTdee),
      newTdee: Math.round(previousTdee),
      deltaTdee: 0,
      trendWeight: series.latestTrend,
    };
  }

  const explicitOrBorderlineSpan = params.minSpanDays ?? (hasLifestyleConditions(data) ? HIGH_VARIANCE_SPAN_DAYS : undefined);
  const useVarianceSpan =
    explicitOrBorderlineSpan === undefined &&
    series.firstDay <= series.latestDay - HIGH_VARIANCE_SPAN_DAYS * DAY &&
    hasHighWeightVariance(series, phaseWeighIns, rolloverMinutes);
  const windowDays = explicitOrBorderlineSpan ?? (useVarianceSpan ? HIGH_VARIANCE_SPAN_DAYS : MIN_SPAN_DAYS);
  const endDay = series.latestDay;
  const startDay = endDay - windowDays * DAY;
  const trendThen = series.byDay.get(startDay);
  if (series.firstDay > startDay || trendThen === undefined) {
    return {
      status: "insufficient_data",
      reason: "low_weigh_ins",
      previousTdee: Math.round(previousTdee),
      newTdee: Math.round(previousTdee),
      deltaTdee: 0,
      trendWeight: series.latestTrend,
    };
  }

  const trendNow = series.latestTrend;
  const weeklyRateKg = ((trendNow - trendThen) / windowDays) * 7;

  // Completed waking days in the rolling window [startDay, endDay).
  const inWindow = intake.filter((d) => d.day >= startDay && d.day < endDay);
  const validLogs = inWindow.filter((d) => !d.incomplete && d.kcal >= previousTdee * FULL_DAY_SHARE);
  const validLogCoverage = validLogs.length / windowDays;
  if (validLogCoverage < MIN_LOG_COVERAGE) {
    return {
      status: "insufficient_data",
      reason: "low_log_coverage",
      previousTdee: Math.round(previousTdee),
      newTdee: Math.round(previousTdee),
      deltaTdee: 0,
      trendWeight: trendNow,
      weeklyRateKg,
      validLogCoverage,
    };
  }

  const meanCValid = validLogs.reduce((sum, d) => sum + d.kcal, 0) / validLogs.length;
  const observedTdee = meanCValid - ((trendNow - trendThen) * kcalPerKg) / windowDays;
  const rawTdee = TDEE_BETA * observedTdee + (1 - TDEE_BETA) * previousTdee;

  const daysSince = lastUpdate === undefined ? 7 : Math.min(7, Math.max(0, (now - lastUpdate) / DAY));
  const maxStep = (MAX_WEEKLY_TDEE_DELTA * daysSince) / 7;
  const clampedDelta = Math.max(-maxStep, Math.min(maxStep, rawTdee - previousTdee));
  const targetTdee = previousTdee + clampedDelta;
  const factor = Math.max(1 - MAX_CORRECTION, Math.min(1 + MAX_CORRECTION, targetTdee / formulaAtWeight));
  const finalTdee = formulaAtWeight * factor;

  return {
    status: "calibrated",
    previousTdee: Math.round(previousTdee),
    newTdee: Math.round(finalTdee),
    deltaTdee: Math.round(finalTdee - previousTdee),
    energyFactor: factor,
    trendWeight: trendNow,
    weeklyRateKg,
    validLogCoverage,
  };
}

/**
 * Convenience wrapper returning the calibrated `energyFactor`, or `undefined`
 * during cold start / insufficient weigh-ins / < 70% complete food logs.
 */
export function measureEnergyFactor(params: {
  data: ProfileData;
  weighIns: WeighIn[];
  intake: DayIntake[];
  targetHistory?: TargetHistory;
  now: number;
  lastUpdate?: number;
  minSpanDays?: number;
  rolloverMinutes?: number;
  coldStartDays?: number;
}): number | undefined {
  const res = evaluateAdaptiveTdee(params);
  return res.status === "calibrated" ? res.energyFactor : undefined;
}

type TargetHistory = NonNullable<Profile["targetHistory"]>;
type SavedPhase = NonNullable<ProfileData["phases"]>[number];

/** Whether readings and timeline together say a phase is over. */
function isPhaseDone(
  data: ProfileData,
  phase: SavedPhase,
  weight: number,
  readings: number,
  now: number,
): boolean {
  const elapsed = (now - (data.phaseStartedAt ?? now)) / WEEK;
  const planned = phase.weeks;
  // Building muscle at a steady weight barely shows on a scale: go by time.
  if (phase.plan === "recomp" && (planned === undefined || elapsed < planned)) return false;
  const isEarly = planned !== undefined && elapsed < planned * EARLY_SHARE;
  if (readings < (isEarly ? EARLY_READINGS : MIN_READINGS)) return false;
  if (phase.goal === "lose") return weight <= phase.targetWeight + ARRIVAL_KG;
  if (phase.goal === "gain") return weight >= phase.targetWeight - ARRIVAL_KG;
  return true;
}

/**
 * The current step's remaining weeks, worked out again from today's weight and
 * burn, so the goal date follows how things are really going.
 */
function retime(data: ProfileData, now: number): ProfileData {
  const phase = data.phases?.at(0);
  const rest = data.phases?.slice(1) ?? [];
  if (!phase || phase.plan === "recomp" || phase.goal === "maintain" || data.phaseStartedAt === undefined) {
    return data;
  }
  // An "All in" cut slows as body fat leaves the high bands; never speeds up mid-way.
  const { bodyFat } = assessBody(data);
  const stepped =
    data.pace === "fast" && phase.plan === "lose"
      ? Math.min(phase.weeklyRateKg, getLossRate(data.weight, "fast", { sex: data.sex, bodyFat }))
      : phase.weeklyRateKg;
  const next = { ...data, weightChangeRate: stepped };
  const left = simulateWeeks(
    buildNutritionInputs(next),
    phase.targetWeight,
    phase.plan === "lose" ? lossRateAlong(data.pace ?? "standard", data.sex, data.weight, bodyFat) : undefined,
  );
  if (left === undefined) return data;
  const elapsed = Math.max(0, Math.round((now - data.phaseStartedAt) / WEEK));
  return { ...next, phases: [{ ...phase, weeklyRateKg: stepped, weeks: elapsed + left }, ...rest] };
}

/**
 * The first weigh-ins replace the weight remembered at onboarding: the same
 * goal body, planned again from the real starting point. Only in the first
 * step; later on the weight already came from the scale.
 */
function calibrate(data: ProfileData, now: number): ProfileData {
  const weighed = { ...data, weighedAt: now };
  if (data.stepsDone || data.phaseStartedAt === undefined) return weighed;
  const planned = planAgain(weighed, now);
  if (planned === weighed || planned.goalReachedAt !== undefined) return weighed;
  // Keep the step's start, so weigh-ins so far still count; add the time gone.
  const elapsed = Math.max(0, Math.round((now - data.phaseStartedAt) / WEEK));
  const first = planned.phases?.at(0);
  const rest = planned.phases?.slice(1) ?? [];
  return {
    ...planned,
    phaseStartedAt: data.phaseStartedAt,
    phases: first
      ? [{ ...first, weeks: first.weeks === undefined ? undefined : first.weeks + elapsed }, ...rest]
      : [],
  };
}

export function buildWeeklyCheckInSummary(params: {
  evaluation: AdaptiveTdeeEvaluation;
  data: ProfileData;
  targets: Targets;
  hitCalorieFloor?: boolean;
}): WeeklyCheckInSummary {
  const { evaluation, data, targets, hitCalorieFloor } = params;
  const goalRate =
    data.goal === "lose"
      ? -Math.abs(data.weightChangeRate)
      : data.goal === "gain"
        ? Math.abs(data.weightChangeRate)
        : 0;
  const dailyTargets = {
    kcal: targets.calories,
    protein_g: targets.protein,
    carbs_g: targets.carbs,
    fat_g: targets.fat,
  };
  if (evaluation.status === "insufficient_data") {
    return {
      status: "insufficient_data",
      reason: evaluation.reason ?? "low_weigh_ins",
      previous_tdee: evaluation.previousTdee,
      new_tdee: evaluation.previousTdee,
      delta_tdee: 0,
      ...(evaluation.trendWeight !== undefined
        ? { trend_weight_kg: Math.round(evaluation.trendWeight * 10) / 10 }
        : {}),
      ...(evaluation.weeklyRateKg !== undefined
        ? { weekly_rate_kg: Math.round(evaluation.weeklyRateKg * 100) / 100 }
        : {}),
      goal_rate_kg: Math.round(goalRate * 100) / 100,
      new_daily_targets: dailyTargets,
      ...(hitCalorieFloor ? { at_calorie_floor: true } : {}),
    };
  }
  return {
    status: "calibrated",
    previous_tdee: evaluation.previousTdee,
    new_tdee: evaluation.newTdee,
    delta_tdee: evaluation.deltaTdee,
    trend_weight_kg: Math.round((evaluation.trendWeight ?? data.weight) * 10) / 10,
    weekly_rate_kg: Math.round((evaluation.weeklyRateKg ?? goalRate) * 100) / 100,
    goal_rate_kg: Math.round(goalRate * 100) / 100,
    new_daily_targets: dailyTargets,
    ...(hitCalorieFloor ? { at_calorie_floor: true } : {}),
  };
}

/** Deterministic offline/Zero-COGS narrator fallback strictly preserving numbers (ISS-077). */
export function formatCheckInFallbackNarrative(
  summary: WeeklyCheckInSummary,
  language: "en" | "hi" = "en",
): string {
  if (summary.status === "insufficient_data") {
    if (language === "hi") {
      return `आपका दैनिक लक्ष्य ${summary.new_daily_targets.kcal} kcal (${summary.new_daily_targets.protein_g}g प्रोटीन) पर स्थिर रखा गया है। सटीक कैलिब्रेशन के लिए नियमित रूप से वजन और पूरे दिन का भोजन लॉग करते रहें।`;
    }
    return `Holding your daily target steady at ${summary.new_daily_targets.kcal} kcal (${summary.new_daily_targets.protein_g}g protein) while more weigh-in and food log data comes in. Keep logging consistently for an accurate metabolism read.`;
  }
  const shift =
    summary.delta_tdee === 0
      ? "held steady"
      : summary.delta_tdee > 0
        ? `increased by +${summary.delta_tdee} kcal`
        : `adjusted by ${summary.delta_tdee} kcal`;
  if (language === "hi") {
    return `आपका ट्रेंड वजन ${summary.trend_weight_kg} kg है और साप्ताहिक गति ${summary.weekly_rate_kg} kg/सप्ताह रही। आपका अनुमानित TDEE ${summary.previous_tdee} से ${summary.new_tdee} kcal अपडेट हुआ है, और नया लक्ष्य ${summary.new_daily_targets.kcal} kcal (${summary.new_daily_targets.protein_g}g प्रोटीन, ${summary.new_daily_targets.carbs_g}g कार्ब्स, ${summary.new_daily_targets.fat_g}g फैट) है।`;
  }
  return `Your smoothed trend weight is ${summary.trend_weight_kg} kg (${summary.weekly_rate_kg} kg/wk vs ${summary.goal_rate_kg} kg/wk goal). Your estimated burn ${shift} from ${summary.previous_tdee} to ${summary.new_tdee} kcal, setting your daily target to ${summary.new_daily_targets.kcal} kcal (${summary.new_daily_targets.protein_g}g protein).`;
}

export type PlanUpdate = {
  data: ProfileData;
  targets: Targets;
  notice: NonNullable<Profile["planNotice"]>;
};

/** The update due now, if any. */
export function getPlanUpdate(params: {
  profile: Profile;
  weighIns: WeighIn[];
  intake: DayIntake[];
  now: number;
  /**
   * With the period log on: the days a jump is likely water (ISS-031). Their
   * weigh-ins neither trigger an update nor count toward the trend or burn,
   * and the burn needs a longer span so a cycle evens out.
   */
  isWaterDay?: (at: number) => boolean;
  /** When anything was last logged (a meal added, changed or deleted): each log is a chance to recalibrate. */
  lastLogAt?: number;
}): PlanUpdate | undefined {
  const { profile, intake, now, isWaterDay, lastLogAt } = params;
  const { data, targets: oldTargets } = profile;
  if (!data || data.goalReachedAt !== undefined || isProtected(data)) return undefined;

  // Older weigh-ins may belong to another plan, or to whoever had the app before.
  const rollover = data.dayRolloverMinutes ?? 0;
  const weighIns = params.weighIns.filter((w) => w.at >= (data.phaseStartedAt ?? 0) && !isWaterDay?.(w.at));
  const trend = getTrendWeight(weighIns, now, rollover);
  const readings = countReadings(weighIns, now, rollover);
  if (trend === undefined || readings < MIN_READINGS) return undefined;
  const weight = Math.round(trend * 10) / 10;

  const phase = data.phases?.at(0);
  const isTooLight = data.goal === "lose" && weight / data.height ** 2 < UNDERWEIGHT_BMI;
  const isDone =
    isTooLight || (phase !== undefined && isPhaseDone(data, phase, weight, readings, now));
  // Days 1-13 Cold-Start guard (extended to >= 21 days for clinical borderline mode) (ISS-076, ISS-091).
  const isBorderline = hasLifestyleConditions(data);
  const coldStartDays = isBorderline ? 21 : COLD_START_DAYS;
  const isColdStart =
    data.phaseStartedAt !== undefined && now - data.phaseStartedAt < coldStartDays * DAY;
  if (!isDone && isColdStart) return undefined;

  const lastUpdate = profile.planUpdatedAt ?? 0;
  const hasNewWeighIn = weighIns.some((w) => w.at > lastUpdate && w.at <= now);
  const hasNewLog = hasNewWeighIn || (lastLogAt !== undefined && lastLogAt > lastUpdate && lastLogAt <= now);
  const isFirstWeighIn = data.weighedAt === undefined;
  if (!isDone && !hasNewLog && !isFirstWeighIn) return undefined;

  const evaluation = evaluateAdaptiveTdee({
    data,
    weighIns,
    intake,
    targetHistory: profile.targetHistory ?? [],
    now,
    lastUpdate: profile.planUpdatedAt,
    rolloverMinutes: rollover,
    coldStartDays,
    ...(isWaterDay || isBorderline ? { minSpanDays: CYCLE_SPAN_DAYS } : {}),
  });
  const measured = evaluation.status === "calibrated" ? evaluation.energyFactor : undefined;
  let next: ProfileData = {
    ...data,
    weight,
    ...(measured === undefined
      ? {}
      : {
          energyFactor: {
            value: measured,
            activityLevel: data.activityLevel,
            dailyMovement: data.dailyMovement,
          },
        }),
  };
  const notice: PlanUpdate["notice"] = {
    kind: "update",
    weight,
    fromKcal: oldTargets.calories,
    toKcal: oldTargets.calories,
    isMeasured: measured !== undefined,
  };
  if (isDone) {
    const rest = (data.phases ?? []).slice(1).filter((p) => !isTooLight || p.goal !== "lose");
    const following = rest.at(0);
    next.phases = rest;
    next.phaseStartedAt = now;
    // Preserve the initial GI adaptation start across phase transitions.
    if (next.adaptationStartedAt === undefined && data.phaseStartedAt !== undefined) {
      next.adaptationStartedAt = data.phaseStartedAt;
    }
    next.goal = following?.goal ?? "maintain";
    next.weightChangeRate = following?.weeklyRateKg ?? 0;
    if (!following) next.goalReachedAt = now;
    next.stepsDone = (data.stepsDone ?? 0) + 1;
    // The scale says it's over; a picture tells whether it was fat that went.
    if (!isTooLight && weight / data.height ** 2 >= UNDERWEIGHT_BMI) next.asksLook = true;
    notice.kind = isTooLight ? "stopped" : following ? "phase" : "goal";
    notice.nextPlan = following?.plan ?? "maintain";
    if (isFirstWeighIn) next.weighedAt = now;
  } else if (isFirstWeighIn) {
    next = calibrate(next, now);
    notice.calibrated = true;
    notice.goalWeight = next.phases?.at(0)?.targetWeight;
  } else {
    next = retime(next, now);
  }

  const fromArrival = getArrival(data);
  const toArrival = isDone ? undefined : getArrival(next);
  const arrivalMoved =
    fromArrival !== undefined &&
    toArrival !== undefined &&
    Math.abs(toArrival - fromArrival) >= MIN_ARRIVAL_CHANGE;
  if (arrivalMoved) {
    notice.fromArrival = fromArrival;
    notice.toArrival = toArrival;
  }

  // Checkpoints: kept through re-timing, rebuilt when the plan changed.
  next.journey = syncJourney(data, next, now);
  const passed =
    data.journey !== undefined && next.journey !== undefined ? next.journey.reached - data.journey.reached : 0;
  if (passed > 0 && next.goalReachedAt === undefined) {
    notice.checkpoint = {
      number: next.journey?.reached ?? 0,
      total: (next.journey?.reached ?? 0) + (next.journey?.ahead.length ?? 0),
    };
  }

  const nutritionInputs = buildNutritionInputs(next, now);
  const { maintenance } = computeEnergy(nutritionInputs);
  const age = getAge(new Date(nutritionInputs.birthDate));
  const { hitCalorieFloor } = computeCalorieTargetWithMeta({
    goal: nutritionInputs.goal,
    weightChangeRate: nutritionInputs.weightChangeRate,
    maintenanceCalories: maintenance,
    sex: nutritionInputs.sex,
    bmr: computeBmr({ age, ...nutritionInputs }),
    age,
  });
  const targets = computeNutritionTargets(nutritionInputs);
  const isWorthIt =
    passed > 0 ||
    isDone ||
    isFirstWeighIn ||
    arrivalMoved ||
    Math.abs(targets.calories - oldTargets.calories) >= MIN_KCAL_CHANGE ||
    Math.abs(weight - data.weight) >= MIN_KG_CHANGE;
  if (!isWorthIt) return undefined;
  notice.toKcal = targets.calories;
  if (hitCalorieFloor) notice.hitCalorieFloor = true;
  notice.summary = buildWeeklyCheckInSummary({
    evaluation,
    data: next,
    targets,
    hitCalorieFloor,
  });
  return { data: next, targets, notice };
}

/** Time to ask for a weigh-in: too few this week, none today, not asked lately. */
export function needsWeighIn(params: { profile: Profile; weighIns: WeighIn[]; now: number }) {
  const { profile, weighIns, now } = params;
  const { data } = profile;
  if (!data || data.goalReachedAt !== undefined || isProtected(data)) return false;
  const quietSince = Math.max(profile.weighInAskedAt ?? 0, data.phaseStartedAt ?? 0);
  if (now - quietSince < REMIND_EVERY) return false;
  const rollover = data.dayRolloverMinutes ?? 0;
  const today = dayOf(now, rollover);
  if (weighIns.some((w) => dayOf(w.at, rollover) === today)) return false;
  return countReadings(weighIns, now, rollover) < MIN_READINGS;
}

/**
 * Surfaces a weekly `insufficient_data` check-in summary when >= 7 days have
 * passed since the last calibration/update without enough weigh-ins or >= 70%
 * complete food logs (ISS-093).
 */
export function getInsufficientCheckInSummary(params: {
  profile: Profile;
  weighIns: WeighIn[];
  intake: DayIntake[];
  now: number;
  isWaterDay?: (at: number) => boolean;
}): WeeklyCheckInSummary | undefined {
  const { profile, intake, now, isWaterDay } = params;
  const { data, targets, planNotice } = profile;
  if (!data || planNotice || data.goalReachedAt !== undefined || isProtected(data)) return undefined;
  const rollover = data.dayRolloverMinutes ?? 0;
  const isBorderline = hasLifestyleConditions(data);
  const coldStartDays = isBorderline ? 21 : COLD_START_DAYS;
  if (data.phaseStartedAt !== undefined && now - data.phaseStartedAt < coldStartDays * DAY) {
    return undefined;
  }
  const lastCheck = Math.max(profile.planUpdatedAt ?? 0, data.phaseStartedAt ?? 0);
  if (now - lastCheck < WEEK) return undefined;
  if (now - (profile.weighInAskedAt ?? 0) < REMIND_EVERY) return undefined;

  const weighIns = params.weighIns.filter((w) => w.at >= (data.phaseStartedAt ?? 0) && !isWaterDay?.(w.at));
  const evaluation = evaluateAdaptiveTdee({
    data,
    weighIns,
    intake,
    targetHistory: profile.targetHistory ?? [],
    now,
    lastUpdate: profile.planUpdatedAt,
    rolloverMinutes: rollover,
    coldStartDays,
    ...(isWaterDay || isBorderline ? { minSpanDays: CYCLE_SPAN_DAYS } : {}),
  });
  if (evaluation.status !== "insufficient_data") return undefined;
  return buildWeeklyCheckInSummary({ evaluation, data, targets });
}

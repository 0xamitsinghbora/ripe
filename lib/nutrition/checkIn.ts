import { planAgain } from "@/lib/body/replan";
import { isProtected } from "@/lib/body/safety";
import type { Profile, ProfileData, Targets } from "@/lib/db/types";
import { simulateWeeks, UNDERWEIGHT_BMI } from "./bodyProjection";
import buildNutritionInputs from "./buildNutritionInputs";
import { kcalPerKg } from "./computeCalorieTarget";
import computeNutritionTargets, { computeEnergy } from "./computeNutritionTargets";
import { getArrival } from "./planTime";

/**
 * Keeps a plan honest: reads the weight log and the food log, learns what this
 * body really burns, and moves the targets and the phase along by itself until
 * the goal is reached.
 */

export type WeighIn = { at: number; kg: number };
/** Calories eaten on one day; `day` is its local midnight. */
export type DayIntake = { day: number; kcal: number };

const DAY = 24 * 60 * 60 * 1000;
const WEEK = 7 * DAY;

/** Weigh-ins this recent make up today's weight. */
const TREND_DAYS = 7;
const UPDATE_EVERY = WEEK;
/** Days with a weigh-in, out of the last seven, before anything moves. */
export const MIN_READINGS = 3;
/** Arriving well before the timeline takes more proof: it may be water. */
const EARLY_READINGS = 5;
const EARLY_SHARE = 0.75;
/** Leave people alone this long between weigh-in reminders. */
const REMIND_EVERY = 2 * DAY;
/** How far back burn is measured. */
const WINDOW_DAYS = 28;
/** Water shifts hide fat changes right after eating changes. */
const SETTLE_DAYS = 7;
const MIN_SPAN_DAYS = 14;
const MIN_WEIGH_IN_DAYS = 6;
/** Share of days with a believable log below which logs are ignored. */
const MIN_COVERAGE = 0.75;
/** A day under this share of maintenance was probably not fully logged. */
const FULL_DAY_SHARE = 0.5;
/** Reject a trend whose error is worth more than this per day. */
const MAX_ERROR_KCAL = 400;
/**
 * The scale has the last word. Someone who eats more than they log keeps more
 * weight than planned, which reads as a lower burn: their logged target drops
 * until the weight moves as planned, so the error cancels out. If they start
 * logging honestly, weight falls faster than planned and the target comes back
 * up. The limits keep a bad month from going far.
 */
const MAX_CORRECTION = 0.2;
/** Most the burn may move in one update. */
const MAX_STEP = 0.04;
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

function withoutTypos(weighIns: WeighIn[]): WeighIn[] {
  if (weighIns.length < 3) return weighIns;
  const middle = median(weighIns.map((w) => w.kg));
  return weighIns.filter((w) => Math.abs(w.kg - middle) <= middle * OUTLIER_SHARE);
}

/** Different days with a weigh-in in the last week. */
export function countReadings(weighIns: WeighIn[], now: number): number {
  const recent = weighIns.filter((w) => w.at <= now && now - w.at <= TREND_DAYS * DAY);
  return new Set(recent.map((w) => new Date(w.at).toDateString())).size;
}

/** Today's weight with day-to-day noise averaged out. */
export function getTrendWeight(weighIns: WeighIn[], now: number): number | undefined {
  const recent = withoutTypos(
    weighIns.filter((w) => w.at <= now && now - w.at <= TREND_DAYS * DAY),
  );
  if (recent.length === 0) return undefined;
  return recent.reduce((sum, w) => sum + w.kg, 0) / recent.length;
}

/** Average target over a stretch of time. */
function averageTarget(history: TargetHistory, start: number, end: number): number | undefined {
  let sum = 0;
  let time = 0;
  history.forEach(({ at, kcal }, i) => {
    const from = Math.max(start, at);
    const to = Math.min(end, history.at(i + 1)?.at ?? end);
    if (to <= from) return;
    sum += kcal * (to - from);
    time += to - from;
  });
  return time > 0 ? sum / time : undefined;
}

/**
 * How this body's burn compares with the formula (1 = as predicted), from
 * calories eaten and the weight that followed. Without enough food logs, the
 * target stands in for what was eaten. Undefined without enough weigh-ins.
 */
export function measureEnergyFactor(params: {
  data: ProfileData;
  weighIns: WeighIn[];
  intake: DayIntake[];
  targetHistory: TargetHistory;
  now: number;
}): number | undefined {
  const { data, intake, targetHistory, now } = params;
  const from = Math.max(
    now - WINDOW_DAYS * DAY,
    (data.phaseStartedAt ?? 0) + SETTLE_DAYS * DAY,
  );
  const points = withoutTypos(params.weighIns.filter((w) => w.at >= from && w.at <= now)).sort(
    (a, b) => a.at - b.at,
  );
  if (new Set(points.map((p) => new Date(p.at).toDateString())).size < MIN_WEIGH_IN_DAYS) {
    return undefined;
  }
  const start = points[0].at;
  const end = points[points.length - 1].at;
  const span = (end - start) / DAY;
  if (span < MIN_SPAN_DAYS) return undefined;

  // Straight line through the weigh-ins, kg per day.
  const n = points.length;
  const xs = points.map((p) => (p.at - start) / DAY);
  const meanX = xs.reduce((a, b) => a + b, 0) / n;
  const meanKg = points.reduce((a, p) => a + p.kg, 0) / n;
  const sxx = xs.reduce((a, x) => a + (x - meanX) ** 2, 0);
  const slope = points.reduce((a, p, i) => a + (xs[i] - meanX) * (p.kg - meanKg), 0) / sxx;
  const residual = points.reduce(
    (a, p, i) => a + (p.kg - meanKg - slope * (xs[i] - meanX)) ** 2,
    0,
  );
  const slopeError = Math.sqrt(residual / (n - 2) / sxx);
  if (slopeError * kcalPerKg > MAX_ERROR_KCAL) return undefined;

  const formula = computeEnergy({
    ...buildNutritionInputs({ ...data, weight: meanKg }),
    energyFactor: 1,
  }).maintenance;

  // Whole days between the first and the last weigh-in; today isn't over yet.
  const firstDay = new Date(start).setHours(0, 0, 0, 0);
  const lastDay = new Date(end).setHours(0, 0, 0, 0);
  const days = Math.round((lastDay - firstDay) / DAY);
  const logged = intake.filter(
    (d) => d.day >= firstDay && d.day < lastDay && d.kcal >= formula * FULL_DAY_SHARE,
  );
  const eaten =
    logged.length / days >= MIN_COVERAGE
      ? logged.reduce((sum, d) => sum + d.kcal, 0) / logged.length
      : averageTarget(targetHistory, start, end);
  if (eaten === undefined) return undefined;
  const measured = eaten - slope * kcalPerKg;
  // The longer the record, the more it counts against the formula.
  const trust = Math.min(1, span / WINDOW_DAYS);
  const factor = Math.max(
    1 - MAX_CORRECTION,
    Math.min(1 + MAX_CORRECTION, 1 + trust * (measured / formula - 1)),
  );
  const { energyFactor } = data;
  const before = energyFactor?.activityLevel === data.activityLevel ? energyFactor.value : 1;
  return Math.max(before - MAX_STEP, Math.min(before + MAX_STEP, factor));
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
  const left = simulateWeeks(buildNutritionInputs(data), phase.targetWeight);
  if (left === undefined) return data;
  const elapsed = Math.max(0, Math.round((now - data.phaseStartedAt) / WEEK));
  return { ...data, phases: [{ ...phase, weeks: elapsed + left }, ...rest] };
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
}): PlanUpdate | undefined {
  const { profile, intake, now } = params;
  const { data, targets: oldTargets } = profile;
  if (!data || data.goalReachedAt !== undefined || isProtected(data)) return undefined;

  // Older weigh-ins may belong to another plan, or to whoever had the app before.
  const weighIns = params.weighIns.filter((w) => w.at >= (data.phaseStartedAt ?? 0));
  const trend = getTrendWeight(weighIns, now);
  const readings = countReadings(weighIns, now);
  if (trend === undefined || readings < MIN_READINGS) return undefined;
  const weight = Math.round(trend * 10) / 10;

  const phase = data.phases?.at(0);
  const isTooLight = data.goal === "lose" && weight / data.height ** 2 < UNDERWEIGHT_BMI;
  const isDone =
    isTooLight || (phase !== undefined && isPhaseDone(data, phase, weight, readings, now));
  const isDue = now - (profile.planUpdatedAt ?? 0) >= UPDATE_EVERY;
  // The first real weight is worth acting on at once.
  const isFirstWeighIn = data.weighedAt === undefined;
  if (!isDone && !isDue && !isFirstWeighIn) return undefined;

  const measured = measureEnergyFactor({
    data,
    weighIns,
    intake,
    targetHistory: profile.targetHistory ?? [],
    now,
  });
  let next: ProfileData = {
    ...data,
    weight,
    ...(measured === undefined
      ? {}
      : { energyFactor: { value: measured, activityLevel: data.activityLevel } }),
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

  const targets = computeNutritionTargets(buildNutritionInputs(next));
  const isWorthIt =
    isDone ||
    isFirstWeighIn ||
    arrivalMoved ||
    Math.abs(targets.calories - oldTargets.calories) >= MIN_KCAL_CHANGE ||
    Math.abs(weight - data.weight) >= MIN_KG_CHANGE;
  if (!isWorthIt) return undefined;
  notice.toKcal = targets.calories;
  return { data: next, targets, notice };
}

/** Time to ask for a weigh-in: too few this week, none today, not asked lately. */
export function needsWeighIn(params: { profile: Profile; weighIns: WeighIn[]; now: number }) {
  const { profile, weighIns, now } = params;
  const { data } = profile;
  if (!data || data.goalReachedAt !== undefined || isProtected(data)) return false;
  const quietSince = Math.max(profile.weighInAskedAt ?? 0, data.phaseStartedAt ?? 0);
  if (now - quietSince < REMIND_EVERY) return false;
  const today = new Date(now).toDateString();
  if (weighIns.some((w) => new Date(w.at).toDateString() === today)) return false;
  return countReadings(weighIns, now) < MIN_READINGS;
}

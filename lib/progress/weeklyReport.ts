import type { Meal, Targets } from "@/shared/domain";
import { round1 } from "@/shared/math";
import { addLocalDays, dayOf, isLogged, wakingDayStart } from "./streaks";
import { trendWeightAt } from "./trendWeight";

/**
 * One week of progress, summarised: how often the user logged, how close they
 * ate to their targets, how the scale moved and how often they trained.
 */

export type WeeklyReport = {
  /** Local midnight of the first day. */
  start: number;
  /** Local midnight after the last day (exclusive). */
  end: number;
  /** Days in the week that have already started (7 for a past week), less skipped ones. */
  daysElapsed: number;
  daysLogged: number;
  /** Averages over logged days only; undefined when nothing was logged. */
  avgCalories?: number;
  avgProtein?: number;
  targetCalories: number;
  targetProtein: number;
  /** Logged days within ±10% of the calorie target. */
  daysOnCalories: number;
  /** Logged days that reached 90% of the protein target. */
  daysOnProtein: number;
  /** Last minus first weigh-in of the week, in kg; undefined with < 2 weigh-ins. */
  weightChangeKg?: number;
  /** Distinct days with at least one logged set. */
  workoutDays: number;
  /** Logged days the week before, for comparison. */
  previousDaysLogged: number;
};

const CALORIE_TOLERANCE = 0.1;
const PROTEIN_SHARE = 0.9;

type ReportInput = {
  meals: Pick<Meal, "status" | "createdAt" | "totalMacros" | "estimated">[];
  targets: Pick<Targets, "calories" | "protein">;
  /** Weigh-ins in kg. */
  weighIns: { at: number; kg: number }[];
  /** Times of logged sets. */
  workoutTimes: number[];
  /** Any time in the week to report on. */
  weekOf: number;
  weekStartsOn: number;
  /** Custom waking-day rollover minutes after midnight. */
  rolloverMinutes?: number;
  now: number;
  /** Days left out of `daysElapsed`: a break the user came back from, or a paused plan. */
  skippedDays?: ReadonlySet<number>;
  /** Filters water-retention weigh-ins (e.g. period days) from `weightChangeKg`. */
  isWaterDay?: (at: number) => boolean;
};

/** Local midnight of the first waking day of the week containing `ms`. */
export function weekStart(ms: number, weekStartsOn: number, rolloverMinutes = 0): number {
  const day = dayOf(ms, rolloverMinutes);
  const offset = (new Date(day).getDay() - weekStartsOn + 7) % 7;
  return addLocalDays(day, -offset);
}

function dailyTotals(
  meals: ReportInput["meals"],
  startDay: number,
  endDay: number,
  rolloverMinutes = 0,
) {
  const days = new Map<number, { kcal: number; protein: number }>();
  const windowStart = wakingDayStart(startDay, rolloverMinutes);
  const windowEnd = wakingDayStart(endDay, rolloverMinutes);
  for (const meal of meals) {
    if (!isLogged(meal) || meal.estimated === true || meal.createdAt < windowStart || meal.createdAt >= windowEnd) continue;
    const day = dayOf(meal.createdAt, rolloverMinutes);
    const total = days.get(day) ?? { kcal: 0, protein: 0 };
    total.kcal += meal.totalMacros?.calories ?? 0;
    total.protein += meal.totalMacros?.protein ?? 0;
    days.set(day, total);
  }
  return days;
}

export function getWeeklyReport(input: ReportInput): WeeklyReport {
  const rollover = input.rolloverMinutes ?? 0;
  const start = weekStart(input.weekOf, input.weekStartsOn, rollover);
  const end = addLocalDays(start, 7);
  const windowStart = wakingDayStart(start, rollover);
  const windowEnd = wakingDayStart(end, rollover);
  const days = dailyTotals(input.meals, start, end, rollover);
  const logged = [...days.values()];
  const { calories: targetCalories, protein: targetProtein } = input.targets;

  const sum = (pick: (d: { kcal: number; protein: number }) => number) =>
    logged.reduce((acc, d) => acc + pick(d), 0);

  const usableWeighIns = input.isWaterDay
    ? input.weighIns.filter((w) => !input.isWaterDay?.(w.at))
    : input.weighIns;
  const weighIns = usableWeighIns
    .filter((w) => w.at >= windowStart && w.at < windowEnd)
    .sort((a, b) => a.at - b.at);
  const prevTrend = trendWeightAt(usableWeighIns, windowStart - 1);
  const thisTrend = trendWeightAt(usableWeighIns, windowEnd - 1);
  const weightChangeKg =
    prevTrend !== undefined && thisTrend !== undefined
      ? round1(thisTrend - prevTrend)
      : weighIns.length >= 2
        ? round1(weighIns[weighIns.length - 1].kg - weighIns[0].kg)
        : undefined;

  let daysElapsed = 0;
  for (let i = 0; i < 7; i++) {
    const day = addLocalDays(start, i);
    if (wakingDayStart(day, rollover) <= input.now && !input.skippedDays?.has(day)) daysElapsed += 1;
  }

  const workoutDays = new Set(
    input.workoutTimes
      .filter((at) => at >= windowStart && at < windowEnd)
      .map((at) => dayOf(at, rollover)),
  ).size;

  return {
    start,
    end,
    daysElapsed,
    daysLogged: logged.length,
    avgCalories: logged.length ? Math.round(sum((d) => d.kcal) / logged.length) : undefined,
    avgProtein: logged.length ? Math.round(sum((d) => d.protein) / logged.length) : undefined,
    targetCalories,
    targetProtein,
    daysOnCalories: logged.filter(
      (d) => targetCalories > 0 && Math.abs(d.kcal - targetCalories) <= targetCalories * CALORIE_TOLERANCE,
    ).length,
    daysOnProtein: logged.filter((d) => targetProtein > 0 && d.protein >= targetProtein * PROTEIN_SHARE).length,
    weightChangeKg,
    workoutDays,
    previousDaysLogged: dailyTotals(input.meals, addLocalDays(start, -7), start, rollover).size,
  };
}

import type { DailyInputEntry, Meal, TapeEntry } from "../domain";
import { DAY_MS, round1 } from "../math";

/**
 * Pure single-pass O(N) 52-week Fitness OS rollup matching the Progress sheet
 * template: weekly inputs (calories, protein, steps, sleep, stress, workouts)
 * next to weekly outputs (avg weight, upper waist, lower waist).
 */

export type WeeklySummaryRow = {
  /** 1-based week index relative to the oldest included week. */
  weekNumber: number;
  /** Local midnight of the first day of this week (epoch ms). */
  start: number;
  /** Local midnight of the last day of this week, inclusive (epoch ms). */
  end: number;
  avgWeightKg?: number;
  avgCalories?: number;
  avgProtein?: number;
  avgSteps?: number;
  avgSleepHours?: number;
  avgStress?: number;
  workouts: number;
  upperWaistCm?: number;
  lowerWaistCm?: number;
  /** Days with food logged in this week. */
  daysLogged: number;
};

export type WaistSiteSummary = {
  start?: number;
  now?: number;
  change?: number;
};

export type WeeklySummaryResult = {
  startingWeightKg?: number;
  nowWeeklyAvgWeightKg?: number;
  weightDeltaKg?: number;
  upperWaist: WaistSiteSummary;
  lowerWaist: WaistSiteSummary;
  /** Ordered oldest -> newest (Week 1 .. Week N, capped at `maxWeeks`). */
  weeks: WeeklySummaryRow[];
};

export type WeeklySummaryInput = {
  meals: Pick<Meal, "status" | "createdAt" | "totalMacros" | "estimated">[];
  weighIns: { at: number; kg: number }[];
  workoutTimes: number[];
  dailyInputs: DailyInputEntry[];
  measurements: readonly TapeEntry[];
  weekStartsOn: number;
  rolloverMinutes?: number;
  now: number;
  maxWeeks?: number;
};

type DayAgg = { kcal: number; protein: number };

type WeekAcc = {
  days: Map<number, DayAgg>;
  weights: number[];
  steps: number[];
  sleeps: number[];
  stresses: number[];
  workoutDays: Set<number>;
  upperWaist?: { at: number; cm: number };
  lowerWaist?: { at: number; cm: number };
};

function localDayStart(ms: number, rolloverMinutes: number): number {
  const shifted = new Date(ms - rolloverMinutes * 60_000);
  shifted.setHours(0, 0, 0, 0);
  return shifted.getTime();
}

function localWeekStart(ms: number, weekStartsOn: number, rolloverMinutes: number): number {
  const day = localDayStart(ms, rolloverMinutes);
  const offset = (new Date(day).getDay() - weekStartsOn + 7) % 7;
  const d = new Date(day);
  d.setDate(d.getDate() - offset);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function addLocalDays(ms: number, days: number): number {
  const d = new Date(ms);
  d.setDate(d.getDate() + days);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function parseDayKeyMs(day: string): number | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!match) return undefined;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const date = Number(match[3]);
  const d = new Date(year, month, date);
  d.setHours(0, 0, 0, 0);
  return Number.isNaN(d.getTime()) ? undefined : d.getTime();
}

function mean(values: readonly number[]): number | undefined {
  if (values.length === 0) return undefined;
  return values.reduce((acc, v) => acc + v, 0) / values.length;
}

function waistSummary(
  measurements: readonly TapeEntry[],
  pick: (entry: TapeEntry) => number | undefined,
): WaistSiteSummary {
  let first: { at: number; cm: number } | undefined;
  let last: { at: number; cm: number } | undefined;
  for (const m of measurements) {
    const val = pick(m);
    if (val === undefined) continue;
    if (!first || m.at < first.at) first = { at: m.at, cm: val };
    if (!last || m.at >= last.at) last = { at: m.at, cm: val };
  }
  if (!first || !last) return {};
  return {
    start: first.cm,
    now: last.cm,
    change: round1(last.cm - first.cm),
  };
}

function ensureWeek(map: Map<number, WeekAcc>, start: number): WeekAcc {
  let acc = map.get(start);
  if (!acc) {
    acc = {
      days: new Map(),
      weights: [],
      steps: [],
      sleeps: [],
      stresses: [],
      workoutDays: new Set(),
    };
    map.set(start, acc);
  }
  return acc;
}

export function buildWeeklySummary(input: WeeklySummaryInput): WeeklySummaryResult {
  const rollover = input.rolloverMinutes ?? 0;
  const maxWeeks = input.maxWeeks ?? 52;
  const currentWeekStart = localWeekStart(input.now, input.weekStartsOn, rollover);
  const buckets = new Map<number, WeekAcc>();

  let earliestWeek = currentWeekStart;
  const trackWeek = (ms: number): number => {
    const ws = localWeekStart(ms, input.weekStartsOn, rollover);
    if (ws < earliestWeek && ws >= currentWeekStart - (maxWeeks - 1) * 7 * DAY_MS - DAY_MS) {
      earliestWeek = ws;
    }
    return ws;
  };

  // Single pass over meals
  for (const meal of input.meals) {
    if (meal.status !== "done" || meal.estimated === true) continue;
    const day = localDayStart(meal.createdAt, rollover);
    const ws = trackWeek(meal.createdAt);
    const acc = ensureWeek(buckets, ws);
    const totals = acc.days.get(day) ?? { kcal: 0, protein: 0 };
    totals.kcal += meal.totalMacros?.calories ?? 0;
    totals.protein += meal.totalMacros?.protein ?? 0;
    acc.days.set(day, totals);
  }

  // Single pass over weigh-ins
  let startingWeightKg: number | undefined;
  let earliestWeightAt = Infinity;
  for (const w of input.weighIns) {
    if (w.at < earliestWeightAt) {
      earliestWeightAt = w.at;
      startingWeightKg = w.kg;
    }
    const ws = trackWeek(w.at);
    ensureWeek(buckets, ws).weights.push(w.kg);
  }

  // Single pass over workout set timestamps
  for (const at of input.workoutTimes) {
    const ws = trackWeek(at);
    ensureWeek(buckets, ws).workoutDays.add(localDayStart(at, rollover));
  }

  // Single pass over daily Health Connect / recovery inputs
  for (const entry of input.dailyInputs) {
    const ms = parseDayKeyMs(entry.day);
    if (ms === undefined) continue;
    const ws = trackWeek(ms + rollover * 60_000);
    const acc = ensureWeek(buckets, ws);
    if (entry.steps !== undefined) acc.steps.push(entry.steps);
    if (entry.sleepHours !== undefined) acc.sleeps.push(entry.sleepHours);
    if (entry.stress !== undefined) acc.stresses.push(entry.stress);
  }

  // Single pass over tape measurements
  for (const m of input.measurements) {
    if (m.upperWaist === undefined && m.lowerWaist === undefined) continue;
    const ws = trackWeek(m.at);
    const acc = ensureWeek(buckets, ws);
    if (m.upperWaist !== undefined && (!acc.upperWaist || m.at >= acc.upperWaist.at)) {
      acc.upperWaist = { at: m.at, cm: m.upperWaist };
    }
    if (m.lowerWaist !== undefined && (!acc.lowerWaist || m.at >= acc.lowerWaist.at)) {
      acc.lowerWaist = { at: m.at, cm: m.lowerWaist };
    }
  }

  // Walk week-by-week from earliestWeek up to currentWeekStart (capped at maxWeeks).
  const weekStarts: number[] = [];
  let cursor = earliestWeek;
  while (cursor <= currentWeekStart) {
    weekStarts.push(cursor);
    cursor = addLocalDays(cursor, 7);
  }
  const boundedStarts = weekStarts.slice(-maxWeeks);

  const weeks: WeeklySummaryRow[] = boundedStarts.map((start, idx) => {
    const acc = buckets.get(start);
    const logged = acc ? [...acc.days.values()] : [];
    const avgKcal = mean(logged.map((d) => d.kcal));
    const avgProt = mean(logged.map((d) => d.protein));
    const avgW = acc ? mean(acc.weights) : undefined;
    const avgSteps = acc ? mean(acc.steps) : undefined;
    const avgSleep = acc ? mean(acc.sleeps) : undefined;
    const avgStress = acc ? mean(acc.stresses) : undefined;
    return {
      weekNumber: idx + 1,
      start,
      end: addLocalDays(start, 6),
      avgWeightKg: avgW !== undefined ? round1(avgW) : undefined,
      avgCalories: avgKcal !== undefined ? Math.round(avgKcal) : undefined,
      avgProtein: avgProt !== undefined ? Math.round(avgProt) : undefined,
      avgSteps: avgSteps !== undefined ? Math.round(avgSteps) : undefined,
      avgSleepHours: avgSleep !== undefined ? round1(avgSleep) : undefined,
      avgStress: avgStress !== undefined ? round1(avgStress) : undefined,
      workouts: acc ? acc.workoutDays.size : 0,
      upperWaistCm: acc?.upperWaist?.cm,
      lowerWaistCm: acc?.lowerWaist?.cm,
      daysLogged: logged.length,
    };
  });

  // Latest week that actually has a weigh-in average.
  let nowWeeklyAvgWeightKg: number | undefined;
  for (let i = weeks.length - 1; i >= 0; i--) {
    if (weeks[i].avgWeightKg !== undefined) {
      nowWeeklyAvgWeightKg = weeks[i].avgWeightKg;
      break;
    }
  }

  return {
    startingWeightKg: startingWeightKg !== undefined ? round1(startingWeightKg) : undefined,
    nowWeeklyAvgWeightKg,
    weightDeltaKg:
      startingWeightKg !== undefined && nowWeeklyAvgWeightKg !== undefined
        ? round1(nowWeeklyAvgWeightKg - startingWeightKg)
        : undefined,
    upperWaist: waistSummary(input.measurements, (m) => m.upperWaist),
    lowerWaist: waistSummary(input.measurements, (m) => m.lowerWaist),
    weeks,
  };
}

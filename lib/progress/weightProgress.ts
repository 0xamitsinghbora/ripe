import { DAY_MS, WEEK_MS } from "@/shared/math";
import type { ProfileData } from "@/shared/domain";
import { trendWeightAt } from "./trendWeight";

type WeighIn = { at: number; kg: number };

/** Longest stretch on the chart; a new weigh-in is hard to see on more. */
const MAX_DAYS = 180;
/** Shortest: two weigh-ins a day apart shouldn't look like a cliff. */
const MIN_DAYS = 14;

export type WeightDay = { at: number; trend: number | null; raw: number | null };

/** One entry a day up to `now`: the trend, and the day's last weigh-in. Empty with no weigh-ins. Sorted input. */
export function weightDays(weighIns: readonly WeighIn[], now: number): WeightDay[] {
  const first = weighIns.at(0);
  if (!first) return [];
  const since = Math.ceil((now - first.at) / DAY_MS) + 1;
  const count = Math.min(MAX_DAYS, Math.max(MIN_DAYS, since));
  return Array.from({ length: count }, (_, i) => {
    const at = now - (count - 1 - i) * DAY_MS;
    const raw = weighIns.filter((w) => w.at <= at && w.at > at - DAY_MS).at(-1)?.kg ?? null;
    return { at, trend: trendWeightAt(weighIns, at) ?? null, raw };
  });
}

/** How much of the way from start to goal is done, 0 to 1. Zero when there's no way to go. */
export function goalShare(startKg: number, nowKg: number, goalKg: number): number {
  const way = goalKg - startKg;
  if (Math.abs(way) < 0.1) return 0;
  return Math.min(1, Math.max(0, (nowKg - startKg) / way));
}

/** Whole weeks left on the plan's line; undefined when it has no end. */
export function weeksToGo(data: Pick<ProfileData, "phases" | "phaseStartedAt">, now: number): number | undefined {
  const { phases, phaseStartedAt } = data;
  if (!phases?.length || phaseStartedAt === undefined) return undefined;
  let weeks = 0;
  for (const phase of phases) {
    if (phase.weeks === undefined) return undefined;
    weeks += phase.weeks;
  }
  return Math.max(0, Math.round(weeks - (now - phaseStartedAt) / WEEK_MS));
}

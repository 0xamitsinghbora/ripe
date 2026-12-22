import { DAY_MS } from "@/shared/math";

/** Days averaged into the trend: one week evens out water and scale noise. */
export const TREND_DAYS = 7;

/** The trend weight at `at`: the mean of weigh-ins in the 7 days up to it. Undefined with none. */
export function trendWeightAt(weighIns: readonly { at: number; kg: number }[], at: number): number | undefined {
  const window = weighIns.filter((w) => w.at <= at && w.at > at - TREND_DAYS * DAY_MS);
  if (window.length === 0) return undefined;
  return Math.round((window.reduce((s, w) => s + w.kg, 0) / window.length) * 10) / 10;
}

/** How far the trend moved in the last 7 days, kg. Undefined until both ends have a weigh-in. */
export function weekWeightChange(weighIns: readonly { at: number; kg: number }[], now: number): number | undefined {
  const current = trendWeightAt(weighIns, now);
  const before = trendWeightAt(weighIns, now - TREND_DAYS * DAY_MS);
  if (current === undefined || before === undefined) return undefined;
  return Math.round((current - before) * 10) / 10;
}

import type { ChartDatum } from "@/components/ui/LineChart";
import { eachDayOfInterval, format, parseISO, startOfMonth, startOfWeek } from "date-fns";

export const chartRanges = ["1M", "3M", "1Y", "All"] as const;
export type ChartRange = (typeof chartRanges)[number];

/** Gap-filled maps keyed by ISO day / week start / month start (see the stats hooks). */
type Buckets = {
  daily: Record<string, number | null>;
  weekly: Record<string, number | null>;
  monthly: Record<string, number | null>;
};

type Granularity = "day" | "week" | "month";

function toSeries(map: Record<string, number | null>, take: number | null, g: Granularity) {
  const entries = Object.entries(map).sort(([a], [b]) => a.localeCompare(b));
  const window = take == null ? entries : entries.slice(-take);
  return window.map(([key, value]): ChartDatum => {
    const date = parseISO(key);
    if (g === "month") {
      return { label: format(date, "MMM yyyy"), axisLabel: format(date, "MMM"), value };
    }
    const day = format(date, "d MMM");
    return { label: g === "week" ? `Week of ${day}` : day, axisLabel: day, value };
  });
}

/** Data for one range: 30 days, 13 weeks, 12 months, or everything at a fitting granularity. */
export function rangeSeries(range: ChartRange, { daily, weekly, monthly }: Buckets) {
  switch (range) {
    case "1M":
      return toSeries(daily, 30, "day");
    case "3M":
      return toSeries(weekly, 13, "week");
    case "1Y":
      return toSeries(monthly, 12, "month");
    case "All": {
      const days = Object.keys(daily).length;
      if (days <= 92) return toSeries(daily, null, "day");
      if (Object.keys(weekly).length <= 60) return toSeries(weekly, null, "week");
      return toSeries(monthly, null, "month");
    }
  }
}

/** Percent change across a series by least-squares slope (robust to one noisy day). */
export function trendPercent(series: ChartDatum[]) {
  const pts = series
    .map((d, i) => (d.value != null ? ([i, d.value] as const) : null))
    .filter((p): p is readonly [number, number] => p !== null);
  if (pts.length < 2) return null;
  const n = pts.length;
  const mx = pts.reduce((s, [x]) => s + x, 0) / n;
  const my = pts.reduce((s, [, y]) => s + y, 0) / n;
  const num = pts.reduce((s, [x, y]) => s + (x - mx) * (y - my), 0);
  const den = pts.reduce((s, [x]) => s + (x - mx) ** 2, 0);
  if (den === 0 || my === 0) return null;
  const slope = num / den;
  return ((slope * (pts[n - 1][0] - pts[0][0])) / my) * 100;
}

export function latestValue(series: ChartDatum[]) {
  for (let i = series.length - 1; i >= 0; i--) {
    const v = series[i].value;
    if (v != null) return v;
  }
  return null;
}

export function averageValue(series: ChartDatum[]) {
  const values = series.map((d) => d.value).filter((v): v is number => v != null);
  return values.length ? values.reduce((s, v) => s + v, 0) / values.length : null;
}

/**
 * Weekly and monthly buckets from a gap-filled daily map: the mean of the days
 * that have data (empty buckets stay null).
 */
function bucketDaily(
  daily: Record<string, number | null>,
  weekStartsOn: 0 | 1 | 2 | 3 | 4 | 5 | 6,
) {
  const group = (keyOf: (d: Date) => string) => {
    const sums = new Map<string, { sum: number; count: number }>();
    for (const [key, value] of Object.entries(daily)) {
      const bucket = keyOf(parseISO(key));
      const acc = sums.get(bucket) ?? { sum: 0, count: 0 };
      if (value != null) {
        acc.sum += value;
        acc.count += 1;
      }
      sums.set(bucket, acc);
    }
    const out: Record<string, number | null> = {};
    for (const [bucket, { sum, count }] of sums) out[bucket] = count ? sum / count : null;
    return out;
  };
  return {
    weekly: group((d) => format(startOfWeek(d, { weekStartsOn }), "yyyy-MM-dd")),
    monthly: group((d) => format(startOfMonth(d), "yyyy-MM-dd")),
  };
}

/** Gap-fills daily entries from `firstAt` to today and computes weekly/monthly buckets. */
export function gapFillAndBucketDaily(
  firstAt: number,
  valueForDay: (key: string) => number | null,
  weekStartsOn: 0 | 1 | 2 | 3 | 4 | 5 | 6,
): Buckets {
  if (!Number.isFinite(firstAt)) return { daily: {}, weekly: {}, monthly: {} };
  const daily: Record<string, number | null> = {};
  for (const day of eachDayOfInterval({ start: firstAt, end: new Date() })) {
    const key = format(day, "yyyy-MM-dd");
    daily[key] = valueForDay(key);
  }
  return { daily, ...bucketDaily(daily, weekStartsOn) };
}

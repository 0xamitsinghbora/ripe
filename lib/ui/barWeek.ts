import { formatInteger } from "@/shared/math";

/** One day in a `BarWeek` chart. */
export type BarDay = {
  /** Full day name, for screen readers: "Wednesday". */
  name: string;
  /** Under the bar: "W". */
  letter: string;
  /** null: nothing logged that day. */
  value: number | null;
};

const format = (value: number) => formatInteger(value);

/** The tallest thing on the chart: the biggest day or the target line. At least 1, so bars never divide by zero. */
export function barWeekMax(days: readonly BarDay[], target?: number): number {
  return Math.max(1, target ?? 0, ...days.map((d) => d.value ?? 0));
}

/** "Calories this week. Wednesday 2,310, 210 over target. Week average 1,980." Days with no data don't count. */
export function barWeekSummary(
  title: string,
  days: readonly BarDay[],
  highlightIndex?: number,
  target?: number,
): string {
  const logged = days.flatMap((d) => (d.value === null ? [] : [d.value]));
  if (logged.length === 0) return `${title}. Nothing logged yet.`;

  const parts = [`${title}.`];
  const day = highlightIndex === undefined ? undefined : days.at(highlightIndex);
  if (day) {
    if (day.value === null) parts.push(`${day.name}, nothing logged.`);
    else {
      const gap = target === undefined ? undefined : Math.round(day.value) - Math.round(target);
      const versus =
        gap === undefined ? "" : gap === 0 ? ", on target" : `, ${format(Math.abs(gap))} ${gap > 0 ? "over" : "under"} target`;
      parts.push(`${day.name} ${format(day.value)}${versus}.`);
    }
  }
  parts.push(`Week average ${format(logged.reduce((sum, v) => sum + v, 0) / logged.length)}.`);
  return parts.join(" ");
}

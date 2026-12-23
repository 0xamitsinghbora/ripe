import { maxOf, minOf } from "@/shared/math";

export type ChartDatum = {
  /** Shown in the scrub tooltip: "12 Nov", "Week of 3 Nov". */
  label: string;
  /** Shorter x-axis label; falls back to `label`. */
  axisLabel?: string;
  /** `null` = no data that day; the line connects across gaps. */
  value: number | null;
  /** What was measured that day, as a small grey dot beside a smoothed line. */
  dot?: number | null;
};

/** "12 values, 1 Nov to 30 Nov. Latest 71.2 kg, lowest 70.8 kg, highest 73 kg." for screen readers. */
export function chartSummary(
  data: ChartDatum[],
  format: (value: number) => string,
  unit: string | undefined,
  goal: number | undefined
): string {
  const points = data.filter((d): d is ChartDatum & { value: number } => d.value !== null);
  const first = points.at(0);
  const last = points.at(-1);
  if (!first || !last) return "Chart with no data yet";
  const show = (v: number) => `${format(v)}${unit ? ` ${unit}` : ""}`;
  const values = points.map((p) => p.value);
  return `Chart of ${points.length} values, ${first.label} to ${last.label}. Latest ${show(last.value)}, lowest ${show(minOf(values))}, highest ${show(maxOf(values))}.${goal === undefined ? "" : ` Goal ${show(goal)}.`}`;
}

import type { ChartDatum } from "./chartSummary";
import { maxOf, minOf } from "@/shared/math";
import { chartTicks } from "./chartTicks";
import { space } from "./tokens";

export const PLOT_TOP = 10;
export const TOOLTIP_PAD_X = space.md;
const X_AXIS_H = 22;
const PLOT_RIGHT = 8;
const Y_LABEL_GAP = 10;
const MAX_X_LABELS = 4;
const X_LABEL_GAP = 12;

type Measure = (text: string) => number;

type Input = {
  data: ChartDatum[];
  width: number;
  height: number;
  /** The phone's text size, already capped. */
  scale: number;
  axisSize: number;
  wholeNumbers: boolean;
  goal?: number;
  goalLabel?: string;
  band?: { low: number; high: number };
  unit?: string;
  formatValue: (value: number) => string;
  /** Text widths in the three fonts the chart draws with. */
  measureAxis: Measure;
  measureValue: Measure;
  measureLabel: Measure;
};

/** Where everything on a line chart goes. Null when there is no room yet or nothing to draw. */
export function chartLayout({
  data,
  width,
  height,
  scale,
  axisSize,
  wholeNumbers,
  goal,
  goalLabel,
  band,
  unit,
  formatValue,
  measureAxis,
  measureValue,
  measureLabel,
}: Input) {
  const values = data.map((d) => d.value).filter((v): v is number => v != null);
  if (width === 0 || values.length === 0) return null;

  const measured = data.map((d) => d.dot).filter((v): v is number => v != null);
  const { lo, hi, step, ticks } = chartTicks(
    Math.min(minOf(values), minOf(measured), goal ?? Infinity, band?.low ?? Infinity),
    Math.max(maxOf(values), maxOf(measured), goal ?? -Infinity, band?.high ?? -Infinity),
    wholeNumbers ? 1 : 0.1,
  );
  const fmtAxis = (t: number) => (step < 1 ? t.toFixed(1) : String(Math.round(t)));
  const tickLabels = ticks.map(fmtAxis);
  const yLabelW = maxOf(tickLabels.map((l) => measureAxis(l)), 0);

  const plotLeft = yLabelW + Y_LABEL_GAP;
  const plotRight = width - PLOT_RIGHT;
  const plotBottom = height - X_AXIS_H * Math.max(1, scale);
  const plotW = plotRight - plotLeft;
  const plotH = plotBottom - PLOT_TOP;
  const n = data.length;

  const xAt = (i: number) => (n === 1 ? plotLeft + plotW / 2 : plotLeft + (i / (n - 1)) * plotW);
  const yAt = (v: number) => PLOT_TOP + ((hi - v) / (hi - lo)) * plotH;

  const points: { x: number; y: number; i: number; v: number }[] = [];
  data.forEach((d, i) => {
    if (d.value != null) points.push({ x: xAt(i), y: yAt(d.value), i, v: d.value });
  });

  const dots = data.flatMap((d, i) => (d.dot == null ? [] : [{ x: xAt(i), y: yAt(d.dot), i }]));

  // On a short chart with large text, number every second line (or third…).
  const tickGap = ticks.length > 1 ? plotH / (ticks.length - 1) : plotH;
  const every = Math.max(1, Math.ceil((axisSize * 1.15) / tickGap));
  const grid = ticks.map((t, k) => ({ y: yAt(t), label: k % every === 0 ? tickLabels[k] : "" }));

  const xLabelsFor = (count: number) =>
    Array.from({ length: count }, (_, k) => {
      const i = count === 1 ? 0 : Math.round((k * (n - 1)) / (count - 1));
      const text = data[i].axisLabel ?? data[i].label;
      const w = measureAxis(text);
      const x = Math.min(Math.max(xAt(i) - w / 2, plotLeft), width - w);
      return { x, text, w, key: i };
    });
  // Fewer dates when they would run into each other.
  let xLabels = xLabelsFor(Math.min(MAX_X_LABELS, n));
  while (
    xLabels.length > 2 &&
    xLabels.some((l, k) => k > 0 && l.w > 0 && l.x < xLabels[k - 1].x + xLabels[k - 1].w + X_LABEL_GAP)
  ) {
    xLabels = xLabelsFor(xLabels.length - 1);
  }

  const valueText = points.map((p) => {
    const v = formatValue(p.v);
    return unit ? `${v} ${unit}` : v;
  });
  const labelText = points.map((p) => data[p.i].label);
  // Fixed tooltip width (widest entry) so scrubbing never triggers a relayout.
  const textW = Math.max(
    ...valueText.map((t) => measureValue(t)),
    ...labelText.map((t) => measureLabel(t)),
  );
  const tooltipWidth = Math.ceil(textW * 1.08) + TOOLTIP_PAD_X * 2;

  return {
    tooltipWidth,
    plotLeft,
    plotRight,
    plotBottom,
    grid,
    goalY: goal === undefined ? undefined : yAt(goal),
    goalLabelX: goalLabel ? plotRight - measureAxis(goalLabel) : 0,
    band: band && { y: yAt(band.high), h: yAt(band.low) - yAt(band.high) },
    dots,
    xLabels,
    points,
    xs: points.map((p) => p.x),
    ys: points.map((p) => p.y),
    valueText,
    labelText,
  };
}

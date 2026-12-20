import { chartTicks } from "@/lib/ui/chartTicks";
import { fontAssets, fontFamilyFor } from "@/lib/ui/fonts";
import type { ColorName } from "@/lib/ui/getColor";
import { haptic } from "@/lib/ui/haptics";
import { radius, space, typeScale } from "@/lib/ui/tokens";
import useColorFamily from "@/lib/ui/useColorFamily";
import useColors from "@/lib/ui/useColors";
import {
  Canvas,
  Circle,
  DashPathEffect,
  Group,
  Line,
  Path,
  Rect,
  Skia,
  Text as SkiaText,
  useFont,
  vec,
} from "@shopify/react-native-skia";
import { useEffect, useMemo, useState } from "react";
import { type LayoutChangeEvent, StyleSheet, useWindowDimensions, View } from "react-native";
import AnimateableText from "react-native-animateable-text";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedReaction,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import Text from "./Text";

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

type Props = {
  data: ChartDatum[];
  height?: number;
  /** Series color. The brand accent by default; macros use their own hue. */
  tone?: ColorName;
  /** Color the chart sits on — used for the ring around dots. */
  background?: ColorName;
  /** Tooltip / axis value text. Runs on the JS thread. */
  formatValue?: (value: number) => string;
  /** A dashed line at this value (the goal weight). */
  goal?: number;
  /** Written on the goal line, at its end: "Goal 68 kg". */
  goalLabel?: string;
  /** A soft strip between two values (the range to stay in). */
  band?: { low: number; high: number };
  /** Appended to tooltip values: "kg", "%". */
  unit?: string;
  /** For counts (reps): no axis steps between whole numbers. */
  wholeNumbers?: boolean;
  emptyLabel?: string;
  /** What a screen reader says; default: a summary of the points (range, latest, low, high). */
  accessibilityLabel?: string;
};

const X_AXIS_H = 22;
const PLOT_TOP = 10;
const PLOT_RIGHT = 8;
const Y_LABEL_GAP = 10;
const MAX_X_LABELS = 4;
const X_LABEL_GAP = 12;
/** Axis text grows with the phone's text size, up to here: the line still needs its room. */
const MAX_TEXT_SCALE = 1.5;
const LINE_W = 2.5;
const TOOLTIP_GAP = 12;
const TOOLTIP_H = 44;
const TOOLTIP_PAD_X = space.md;
const TOOLTIP_VALUE_SIZE = typeScale.subhead.fontSize;
const TOOLTIP_LABEL_SIZE = typeScale.caption.fontSize;

/**
 * Monotone cubic (Fritsch–Carlson): smooth like a spline, but never overshoots
 * between points, so a dip in the curve is always a dip in the data.
 */
export function monotonePath(pts: { x: number; y: number }[]) {
  const path = Skia.Path.Make();
  const n = pts.length;
  if (n === 0) return path;
  path.moveTo(pts[0].x, pts[0].y);
  if (n === 1) return path;

  const d = pts.slice(0, -1).map((p, k) => (pts[k + 1].y - p.y) / (pts[k + 1].x - p.x));
  const t = pts.map((_, k) => {
    if (k === 0) return d[0];
    if (k === n - 1) return d[n - 2];
    return d[k - 1] * d[k] <= 0 ? 0 : (d[k - 1] + d[k]) / 2;
  });
  for (let k = 0; k < n - 1; k++) {
    if (d[k] === 0) {
      t[k] = 0;
      t[k + 1] = 0;
      continue;
    }
    const a = t[k] / d[k];
    const b = t[k + 1] / d[k];
    const s = a * a + b * b;
    if (s > 9) {
      const tau = 3 / Math.sqrt(s);
      t[k] = tau * a * d[k];
      t[k + 1] = tau * b * d[k];
    }
  }
  for (let k = 0; k < n - 1; k++) {
    const p = pts[k];
    const q = pts[k + 1];
    const h = (q.x - p.x) / 3;
    path.cubicTo(p.x + h, p.y + t[k] * h, q.x - h, q.y - t[k + 1] * h, q.x, q.y);
  }
  return path;
}

function defaultFormat(value: number) {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

/**
 * Line chart: hairline grid, one round-joined ink line, a dot on the latest
 * value, and an optional dashed goal line. No area fill. Drag horizontally — or long-press — to scrub; a
 * tooltip follows the nearest point with a selection haptic per step.
 *
 * Fits the whole `data` in its width — pick the window with a range control.
 */
export default function LineChart({
  data,
  height = 220,
  tone = "accent",
  background = "surface",
  formatValue = defaultFormat,
  goal,
  goalLabel,
  band,
  unit,
  wholeNumbers = false,
  emptyLabel,
  accessibilityLabel,
}: Props) {
  const { color } = useColors();
  const { tint: bandTint } = useColorFamily("fiber");
  const [width, setWidth] = useState(0);

  const scale = Math.min(useWindowDimensions().fontScale, MAX_TEXT_SCALE);
  const axisSize = typeScale.caption.fontSize * scale;
  const tooltipH = TOOLTIP_H * Math.max(1, scale);
  const font = useFont(fontAssets.PlusJakartaSans_500Medium, axisSize);
  const valueFont = useFont(fontAssets.PlusJakartaSans_600SemiBold, TOOLTIP_VALUE_SIZE * scale);
  const labelFont = useFont(fontAssets.PlusJakartaSans_500Medium, TOOLTIP_LABEL_SIZE * scale);
  const hasData = data.some((d) => d.value != null);

  // As numbers: a band written inline is a new object on every render.
  const bandLow = band?.low;
  const bandHigh = band?.high;
  const model = useMemo(() => {
    const values = data.map((d) => d.value).filter((v): v is number => v != null);
    if (width === 0 || values.length === 0 || !font || !valueFont || !labelFont) return null;

    const measured = data.map((d) => d.dot).filter((v): v is number => v != null);
    const { lo, hi, step, ticks } = chartTicks(
      Math.min(...values, ...measured, goal ?? Infinity, bandLow ?? Infinity),
      Math.max(...values, ...measured, goal ?? -Infinity, bandHigh ?? -Infinity),
      wholeNumbers ? 1 : 0.1,
    );
    const fmtAxis = (t: number) => (step < 1 ? t.toFixed(1) : String(Math.round(t)));
    const tickLabels = ticks.map(fmtAxis);
    const yLabelW = Math.max(...tickLabels.map((l) => font.measureText(l).width));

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

    const line = monotonePath(points);
    const dots = data.flatMap((d, i) => (d.dot == null ? [] : [{ x: xAt(i), y: yAt(d.dot), i }]));

    // On a short chart with large text, number every second line (or third…).
    const tickGap = ticks.length > 1 ? plotH / (ticks.length - 1) : plotH;
    const every = Math.max(1, Math.ceil((axisSize * 1.15) / tickGap));
    const grid = ticks.map((t, k) => ({ y: yAt(t), label: k % every === 0 ? tickLabels[k] : "" }));

    const xLabelsFor = (count: number) =>
      Array.from({ length: count }, (_, k) => {
        const i = count === 1 ? 0 : Math.round((k * (n - 1)) / (count - 1));
        const text = data[i].axisLabel ?? data[i].label;
        const w = font.measureText(text).width;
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
      ...valueText.map((t) => valueFont.measureText(t).width),
      ...labelText.map((t) => labelFont.measureText(t).width),
    );
    const tooltipWidth = Math.ceil(textW * 1.08) + TOOLTIP_PAD_X * 2;

    return {
      tooltipWidth,
      plotLeft,
      plotRight,
      plotBottom,
      grid,
      goalY: goal === undefined ? undefined : yAt(goal),
      goalLabelX: goalLabel ? plotRight - font.measureText(goalLabel).width : 0,
      band:
        bandLow === undefined || bandHigh === undefined
          ? undefined
          : { y: yAt(bandHigh), h: yAt(bandLow) - yAt(bandHigh) },
      dots,
      xLabels,
      line,
      points,
      xs: points.map((p) => p.x),
      ys: points.map((p) => p.y),
      valueText,
      labelText,
    };
  }, [data, width, height, font, valueFont, labelFont, formatValue, goal, goalLabel, bandLow, bandHigh, unit, wholeNumbers, scale, axisSize]);

  // Draw-in on data change.
  const progress = useSharedValue(0);
  useEffect(() => {
    progress.value = 0;
    progress.value = withTiming(1, { duration: 700, easing: Easing.out(Easing.cubic) });
  }, [model, progress]);

  // Scrubber state. -1 = not scrubbing.
  const active = useSharedValue(-1);

  const xs = model?.xs ?? [];
  const ys = model?.ys ?? [];
  const valueText = model?.valueText ?? [];
  const labelText = model?.labelText ?? [];
  const plotBottom = model?.plotBottom ?? 0;
  const tooltipW = model?.tooltipWidth ?? 0;

  const nearest = (x: number) => {
    "worklet";
    let lo = 0;
    let hi = xs.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (xs[mid] < x) lo = mid + 1;
      else hi = mid;
    }
    if (lo > 0 && Math.abs(xs[lo - 1] - x) <= Math.abs(xs[lo] - x)) return lo - 1;
    return lo;
  };

  const scrubTo = (x: number) => {
    "worklet";
    if (xs.length === 0) return;
    active.value = nearest(x);
  };
  const release = () => {
    "worklet";
    active.value = -1;
  };

  useAnimatedReaction(
    () => active.value,
    (curr, prev) => {
      if (curr >= 0 && curr !== prev) scheduleOnRN(haptic.selection);
    },
  );

  const drag = Gesture.Pan()
    .activeOffsetX([-6, 6])
    .failOffsetY([-12, 12])
    .onStart((e) => { scrubTo(e.x); })
    .onUpdate((e) => { scrubTo(e.x); })
    .onEnd(release);
  const hold = Gesture.Pan()
    .activateAfterLongPress(150)
    .onStart((e) => { scrubTo(e.x); })
    .onUpdate((e) => { scrubTo(e.x); })
    .onEnd(release);
  const gesture = Gesture.Race(drag, hold);

  const cursorX = useDerivedValue(() => (active.value >= 0 ? xs[active.value] : -100));
  const cursorY = useDerivedValue(() => (active.value >= 0 ? ys[active.value] : -100));
  const cursorTop = useDerivedValue(() => vec(cursorX.value, PLOT_TOP));
  const cursorBottom = useDerivedValue(() => vec(cursorX.value, plotBottom));
  const scrubOpacity = useDerivedValue(() => (active.value >= 0 ? 1 : 0));
  // Fade the resting decorations while scrubbing so the cursor reads.
  const restOpacity = useDerivedValue(() => (active.value >= 0 ? 0.35 : progress.value));

  const tooltipStyle = useAnimatedStyle(() => {
    if (active.value < 0) return { opacity: 0 };
    const x = xs[active.value];
    const y = ys[active.value];
    const left = Math.min(Math.max(x - tooltipW / 2, 0), width - tooltipW);
    const above = y - tooltipH - TOOLTIP_GAP;
    const top = above >= 0 ? above : y + TOOLTIP_GAP;
    return { opacity: 1, transform: [{ translateX: left }, { translateY: top }] };
  });

  const valueProps = useAnimatedProps(() => ({
    text: active.value >= 0 ? valueText[active.value] : "",
  }));
  const labelProps = useAnimatedProps(() => ({
    text: active.value >= 0 ? labelText[active.value] : "",
  }));

  const onLayout = (e: LayoutChangeEvent) => {
    const w = Math.round(e.nativeEvent.layout.width);
    if (w !== width) setWidth(w);
  };

  if (width > 0 && !hasData) {
    return (
      <View style={[styles.empty, { height }]} onLayout={onLayout}>
        <Text variant="subhead" tone="textTertiary">
          {emptyLabel ?? "No data yet"}
        </Text>
      </View>
    );
  }

  const series = color(tone);
  const ring = color(background);
  const last = model?.points.at(-1);

  return (
    <GestureDetector gesture={gesture}>
      <View
        style={{ height }}
        onLayout={onLayout}
        accessible
        accessibilityRole="image"
        accessibilityLabel={accessibilityLabel ?? chartSummary(data, formatValue, unit, goal)}
      >
        {model && (
          <>
            <Canvas style={StyleSheet.absoluteFill}>
              {model.band ? (
                <Rect
                  x={model.plotLeft}
                  y={model.band.y}
                  width={model.plotRight - model.plotLeft}
                  height={model.band.h}
                  color={bandTint}
                />
              ) : null}
              {model.grid.map((g) => (
                <Group key={g.y}>
                  <Line
                    p1={vec(model.plotLeft, g.y)}
                    p2={vec(model.plotRight, g.y)}
                    color={color("border")}
                    strokeWidth={1}
                  />
                  <SkiaText
                    x={0}
                    y={g.y + axisSize * 0.35}
                    text={g.label}
                    font={font}
                    color={color("textTertiary")}
                  />
                </Group>
              ))}
              {model.xLabels.map((l) => (
                <SkiaText
                  key={l.key}
                  x={l.x}
                  y={height - 6}
                  text={l.text}
                  font={font}
                  color={color("textTertiary")}
                />
              ))}

              {model.goalY === undefined ? null : (
                <Line
                  p1={vec(model.plotLeft, model.goalY)}
                  p2={vec(model.plotRight, model.goalY)}
                  color={color("goalLine")}
                  strokeWidth={1.5}
                >
                  <DashPathEffect intervals={[5, 5]} />
                </Line>
              )}
              {model.goalY !== undefined && goalLabel ? (
                <SkiaText
                  x={model.goalLabelX}
                  y={model.goalY - 6}
                  text={goalLabel}
                  font={font}
                  color={color("textSecondary")}
                />
              ) : null}

              {model.dots.map((d) => (
                <Circle key={d.i} cx={d.x} cy={d.y} r={2} color={color("textTertiary")} />
              ))}

              <Path
                path={model.line}
                color={series}
                style="stroke"
                strokeWidth={LINE_W}
                strokeJoin="round"
                strokeCap="round"
                end={progress}
              />

              <Group opacity={restOpacity}>
                {last && (
                  <>
                    <Circle cx={last.x} cy={last.y} r={7} color={ring} />
                    <Circle cx={last.x} cy={last.y} r={5} color={series} />
                  </>
                )}
              </Group>

              <Group opacity={scrubOpacity}>
                <Line
                  p1={cursorTop}
                  p2={cursorBottom}
                  color={color("textTertiary")}
                  strokeWidth={1}
                />
                <Circle cx={cursorX} cy={cursorY} r={8} color={ring} />
                <Circle cx={cursorX} cy={cursorY} r={5.5} color={series} />
              </Group>
            </Canvas>

            <Animated.View
              pointerEvents="none"
              style={[
                styles.tooltip,
                { width: tooltipW, height: tooltipH, backgroundColor: color("accent") },
                tooltipStyle,
              ]}
            >
              <AnimateableText
                animatedProps={valueProps}
                maxFontSizeMultiplier={MAX_TEXT_SCALE}
                style={[
                  styles.tooltipValue,
                  { color: color("onAccent"), fontVariant: ["tabular-nums"] },
                ]}
              />
              <AnimateableText
                animatedProps={labelProps}
                maxFontSizeMultiplier={MAX_TEXT_SCALE}
                style={[styles.tooltipLabel, { color: color("onAccent", 0.65) }]}
              />
            </Animated.View>
          </>
        )}
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  empty: {
    alignItems: "center",
    justifyContent: "center",
  },
  tooltip: {
    position: "absolute",
    top: 0,
    left: 0,
    paddingHorizontal: TOOLTIP_PAD_X,
    borderRadius: radius.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  tooltipValue: {
    fontSize: TOOLTIP_VALUE_SIZE,
    fontFamily: fontFamilyFor("text", 600),
    includeFontPadding: false,
  },
  tooltipLabel: {
    fontSize: TOOLTIP_LABEL_SIZE,
    fontFamily: fontFamilyFor("text", 500),
    includeFontPadding: false,
  },
});

/** "12 values, 1 Nov to 30 Nov. Latest 71.2 kg, lowest 70.8 kg, highest 73 kg." for screen readers. */
function chartSummary(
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
  return `Chart of ${points.length} values, ${first.label} to ${last.label}. Latest ${show(last.value)}, lowest ${show(Math.min(...values))}, highest ${show(Math.max(...values))}.${goal === undefined ? "" : ` Goal ${show(goal)}.`}`;
}

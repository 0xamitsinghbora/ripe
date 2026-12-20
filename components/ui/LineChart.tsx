import { chartLayout, PLOT_TOP, TOOLTIP_PAD_X } from "@/lib/ui/chartLayout";
import { chartSummary, type ChartDatum } from "@/lib/ui/chartSummary";
import { fontAssets, fontFamilyFor } from "@/lib/ui/fonts";
import type { ColorName } from "@/lib/ui/getColor";
import { haptic } from "@/lib/ui/haptics";
import { radius, typeScale } from "@/lib/ui/tokens";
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
import { monotonePath } from "./monotonePath";
import Text from "./Text";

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

/** Axis text grows with the phone's text size, up to here: the line still needs its room. */
const MAX_TEXT_SCALE = 1.5;
const LINE_W = 2.5;
const TOOLTIP_GAP = 12;
const TOOLTIP_H = 44;
const TOOLTIP_VALUE_SIZE = typeScale.subhead.fontSize;
const TOOLTIP_LABEL_SIZE = typeScale.caption.fontSize;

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
    if (width === 0 || !font || !valueFont || !labelFont) return null;
    const layout = chartLayout({
      data,
      width,
      height,
      scale,
      axisSize,
      wholeNumbers,
      goal,
      goalLabel,
      band: bandLow === undefined || bandHigh === undefined ? undefined : { low: bandLow, high: bandHigh },
      unit,
      formatValue,
      measureAxis: (text) => font.measureText(text).width,
      measureValue: (text) => valueFont.measureText(text).width,
      measureLabel: (text) => labelFont.measureText(text).width,
    });
    return layout && { ...layout, line: monotonePath(layout.points) };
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

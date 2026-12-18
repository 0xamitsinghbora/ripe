import type { ColorName } from "@/lib/ui/getColor";
import { spring } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import { useReducedMotion, useSharedValue, withSpring } from "react-native-reanimated";
import CircularProgress from "./CircularProgress";

export type ProgressSegment = {
  value: number;
  color?: string;
  tone?: ColorName;
};

type Props = {
  /** 0–1. Values above 1 are clamped (show "over" in the label instead). */
  progress: number;
  size?: number;
  strokeWidth?: number;
  /** Ring color. Overrides `tone`; defaults to the text color (monochrome calories ring). */
  color?: string;
  /** Semantic color token for the ring (e.g. `"diet"`, `"workout"`, `"recovery"`, `"sleep"`). */
  tone?: ColorName;
  /** Track color behind the active arc. Defaults to `fill`. */
  trackColor?: string;
  /** Optional multi-segment arcs (e.g. 4-pillar ring). */
  segments?: readonly ProgressSegment[];
  /** Content drawn in the middle (icon, Stat). */
  children?: React.ReactNode;
};

/**
 * Animated progress ring. Track uses `fill`, round caps, springs to its value.
 * Calories: default color. Pillars/macros: pass `tone="diet"` or `color={color("protein")}`.
 */
export default function ProgressRing({
  progress,
  size = 96,
  strokeWidth = 8,
  color: ringColor,
  tone,
  trackColor,
  segments,
  children,
}: Props) {
  const { color } = useColors();
  const reduceMotion = useReducedMotion();
  const value = useSharedValue(0);

  useEffect(() => {
    const target = Math.min(Math.max(progress, 0), 1);
    value.value = reduceMotion ? target : withSpring(target, spring.smooth);
  }, [progress, reduceMotion, value]);

  const resolvedRingColor = ringColor ?? (tone ? color(tone) : color("text"));
  const resolvedTrackColor = trackColor ?? color("fill");

  const hasSegments = segments !== undefined && segments.length > 0;
  const segmentValues = hasSegments
    ? segments.map((s) => Math.min(Math.max(s.value, 0), 1))
    : undefined;
  const segmentColors = hasSegments
    ? segments.map((s) => s.color ?? (s.tone ? color(s.tone) : resolvedRingColor))
    : undefined;

  const accessiblePercent = hasSegments
    ? Math.round(
        Math.min(
          1,
          segments.reduce((sum, s) => sum + Math.max(0, s.value), 0),
        ) * 100,
      )
    : Math.round(Math.min(1, Math.max(0, progress)) * 100);

  return (
    <View
      style={{ width: size, height: size }}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: accessiblePercent }}
    >
      <CircularProgress
        progress={segmentValues ?? value}
        size={size}
        strokeWidth={strokeWidth}
        color={segmentColors ?? resolvedRingColor}
        trackColor={resolvedTrackColor}
      />
      {children ? <View style={styles.center}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
  },
});

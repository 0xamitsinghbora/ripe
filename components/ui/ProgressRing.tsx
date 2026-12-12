import { spring } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import { useReducedMotion, useSharedValue, withSpring } from "react-native-reanimated";
import CircularProgress from "./CircularProgress";

type Props = {
  /** 0–1. Values above 1 are clamped (show "over" in the label instead). */
  progress: number;
  size?: number;
  strokeWidth?: number;
  /** Ring color. Defaults to the text color (monochrome calories ring). */
  color?: string;
  /** Track color. Defaults to `fill`. */
  trackColor?: string;
  /** Content drawn in the middle (icon, Stat). */
  children?: React.ReactNode;
};

/**
 * Animated progress ring. Track uses `fill`, round caps, springs to its value.
 * Calories: default color. Macros: pass color("protein") etc.
 */
export default function ProgressRing({
  progress,
  size = 96,
  strokeWidth = 8,
  color: ringColor,
  trackColor,
  children,
}: Props) {
  const { color } = useColors();
  const reduceMotion = useReducedMotion();
  const value = useSharedValue(0);

  useEffect(() => {
    const target = Math.min(Math.max(progress, 0), 1);
    value.value = reduceMotion ? target : withSpring(target, spring.smooth);
  }, [progress, reduceMotion, value]);

  return (
    <View
      style={{ width: size, height: size }}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(Math.min(1, Math.max(0, progress)) * 100) }}
    >
      <CircularProgress
        progress={value}
        size={size}
        strokeWidth={strokeWidth}
        color={ringColor ?? color("text")}
        trackColor={trackColor ?? color("fill")}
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

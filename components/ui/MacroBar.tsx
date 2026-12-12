import { radius, space, spring } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import Text from "./Text";

type Props = {
  label: string;
  value: number;
  target: number;
  unit?: string;
  /** Bar color. Defaults to text color; pass a macro color for macros. */
  color?: string;
  /**
   * Cronometer rule: color only when it means something. With `status`, the
   * bar turns warning near the target and danger when over.
   */
  status?: boolean;
};

/** Thin labeled progress bar: `Protein  92 / 140 g`. */
export default function MacroBar({ label, value, target, unit = "g", color: barColor, status }: Props) {
  const { color } = useColors();
  const reduceMotion = useReducedMotion();
  const ratio = target > 0 ? value / target : 0;
  const width = useSharedValue(0);

  useEffect(() => {
    const t = Math.min(Math.max(ratio, 0), 1);
    width.value = reduceMotion ? t : withSpring(t, spring.smooth);
  }, [ratio, reduceMotion, width]);

  const fillStyle = useAnimatedStyle(() => ({ width: `${width.value * 100}%` }));

  const resolved = status
    ? ratio > 1.05
      ? color("danger")
      : ratio > 0.9
        ? color("success")
        : (barColor ?? color("text"))
    : (barColor ?? color("text"));

  return (
    <View
      style={styles.wrap}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={`${label}, ${Math.round(value)} of ${Math.round(target)} ${unit}`}
      accessibilityValue={{ min: 0, max: Math.max(1, Math.round(target)), now: Math.round(value) }}
    >
      <View style={styles.labels}>
        <Text variant="subhead">{label}</Text>
        <Text variant="subhead" tone="textSecondary" numeric>
          {Math.round(value).toLocaleString()} / {Math.round(target).toLocaleString()} {unit}
        </Text>
      </View>
      <View style={[styles.track, { backgroundColor: color("fill") }]}>
        <Animated.View style={[styles.fill, { backgroundColor: resolved }, fillStyle]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: space.sm,
  },
  labels: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
  },
  track: {
    height: 6,
    borderRadius: radius.full,
    overflow: "hidden",
  },
  fill: {
    height: "100%",
    borderRadius: radius.full,
  },
});

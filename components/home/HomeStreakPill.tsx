import { StyleSheet } from "react-native";
import { useRouter } from "expo-router";
import useColors from "@/lib/ui/useColors";
import { continuousCurve, minTouch, radius, space } from "@/lib/ui/tokens";
import Text from "../ui/Text";
import PressableScale from "../ui/PressableScale";
import { FlameIcon } from "lucide-react-native";
import { useStreak } from "@/lib/progress/useProgress";

/** The logging streak; opens the weekly report. */
export default function HomeStreakPill() {
  const { color } = useColors();
  const router = useRouter();
  const streak = useStreak();
  const active = streak.current > 0;
  // An at-risk streak is still alive; the hollow flame says "log today to keep it".
  const flame = active ? color("accent") : color("textTertiary");

  return (
    <PressableScale
      feedback="light"
      onPress={() => {
        router.navigate("/app/(home)/weekly-report");
      }}
      // A slimmer pill, with the touch area kept at >= 44dp.
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={`${streak.current}-day streak. Open your weekly report`}
      style={[
        styles.pill,
        continuousCurve,
        {
          backgroundColor: active ? color("accentSoft") : color("surface"),
          borderColor: active ? color("accent", 0.35) : color("border", 0.7),
        },
      ]}
    >
      <FlameIcon size={15} color={flame} fill={streak.isAtRisk || !active ? "transparent" : flame} />
      <Text variant="subhead" weight="700" numeric color={active ? color("accent") : color("textSecondary")}>
        {streak.current}
      </Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: "row",
    gap: space.xs,
    minHeight: 34,
    minWidth: minTouch,
    paddingHorizontal: space.md,
    borderRadius: radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
  },
});

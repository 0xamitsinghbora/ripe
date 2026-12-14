import { StyleSheet } from "react-native";
import { useRouter } from "expo-router";
import useColors from "@/lib/ui/useColors";
import { minTouch, radius, space } from "@/lib/ui/tokens";
import Text from "../ui/Text";
import PressableScale from "../ui/PressableScale";
import { FlameIcon } from "lucide-react-native";
import { useStreak } from "@/lib/progress/useProgress";

/** The logging streak; opens the weekly report. */
export default function HomeStreakPill() {
  const { color } = useColors();
  const router = useRouter();
  const streak = useStreak();
  // An at-risk streak is still alive; the hollow flame says "log today to keep it".
  const flame = streak.current > 0 ? color("accent") : color("textTertiary");

  return (
    <PressableScale
      feedback="light"
      onPress={() => {
        router.navigate("/app/(home)/weekly-report");
      }}
      // A slimmer pill, with the touch area kept at 44.
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={`${streak.current}-day streak. Open your weekly report`}
      style={[styles.pill, { backgroundColor: color("fill", 0.7) }]}
    >
      <FlameIcon size={16} color={flame} fill={streak.isAtRisk || streak.current === 0 ? "transparent" : flame} />
      <Text variant="subhead" weight="600" numeric>
        {streak.current}
      </Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: "row",
    gap: space.xs,
    minHeight: 32,
    minWidth: minTouch,
    paddingHorizontal: space.md,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
});

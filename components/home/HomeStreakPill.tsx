import { StyleSheet } from "react-native";
import { useRouter } from "expo-router";
import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import { useStreak } from "@/lib/progress/useProgress";
import { radius, space } from "@/lib/ui/tokens";
import useColorFamily from "@/lib/ui/useColorFamily";

/** One day is not a streak yet. */
const MIN_STREAK = 2;

/** "12-day streak"; opens the weekly report. Nothing under two days. */
export default function HomeStreakPill() {
  const { tint, ink } = useColorFamily("carbs");
  const router = useRouter();
  const { current } = useStreak();
  if (current < MIN_STREAK) return null;

  return (
    <PressableScale
      feedback="light"
      onPress={() => {
        router.navigate("/app/(home)/weekly-report");
      }}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel={`${current}-day streak. Open your weekly report`}
      style={[styles.pill, { backgroundColor: tint }]}
    >
      <Text variant="caption" weight="700" numeric color={ink}>
        {`${current}-day streak`}
      </Text>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  pill: { minHeight: 32, paddingHorizontal: space.md, borderRadius: radius.full, justifyContent: "center" },
});

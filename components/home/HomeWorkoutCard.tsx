import { useRouter } from "expo-router";
import { ArrowUpRightIcon, CheckIcon, DumbbellIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import { useWorkoutSession } from "@/context/WorkoutSessionContext";
import { useWorkoutPlan } from "@/lib/db/hooks";
import { continuousCurve, gutter, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { planToday } from "@/lib/workout/planToday";

type Props = {
  /** Apply screen horizontal padding directly (true by default for standalone callers). */
  inset?: boolean;
};

/**
 * Today's session from the workout plan as a vibrant Workout-pillar bento card.
 * Opens the Workout tab, or resumes an active session. Nothing without a plan.
 */
export default function HomeWorkoutCard({ inset = true }: Props) {
  const router = useRouter();
  const { color, scheme } = useColors();
  const plan = useWorkoutPlan();
  const { workoutHistory, activeSession, resumeWorkout } = useWorkoutSession();

  if (!plan || plan.days.length === 0) return null;
  const today = planToday(plan, workoutHistory);
  // `planToday` keeps the index inside the plan.
  const day = plan.days[today.index];

  const running = activeSession !== null;
  const label = today.done
    ? "Trained today"
    : running
      ? "In progress"
      : "Workout";
  // The count first: a long focus ("Chest, Back, Shoulders & Arms") is what gets cut.
  const detail = [`${day.exercises.length} exercises`, day.focus]
    .filter(Boolean)
    .join(" · ");

  const fg = scheme === "dark" ? color("onAccent") : color("onColor");
  const fgMuted = scheme === "dark" ? color("onAccent", 0.78) : color("white", 0.86);
  const badgeBg = scheme === "dark" ? color("onAccent", 0.14) : color("white", 0.2);

  const card = (
    <PressableScale
      feedback="light"
      scaleTo={0.98}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${day.name}, ${detail}`}
      onPress={() => {
        if (running) resumeWorkout();
        else router.navigate("/app/(tabs)/workout");
      }}
      style={[
        styles.bentoCard,
        continuousCurve,
        { backgroundColor: color("workout") },
      ]}
    >
      <View style={styles.topRow}>
        <View style={[styles.iconTile, continuousCurve, { backgroundColor: badgeBg }]}>
          {today.done ? (
            <CheckIcon size={17} strokeWidth={2.5} color={fg} />
          ) : (
            <DumbbellIcon size={17} strokeWidth={2.2} color={fg} />
          )}
        </View>
        <View style={[styles.actionBadge, { backgroundColor: badgeBg }]}>
          <ArrowUpRightIcon size={14} strokeWidth={2.3} color={fg} />
        </View>
      </View>

      <View style={styles.body}>
        <Text variant="overline" color={fgMuted} numberOfLines={1}>
          {label}
        </Text>
        <Text variant="headline" weight="700" color={fg} numberOfLines={2}>
          {day.name}
        </Text>
        <Text variant="caption" color={fgMuted} numberOfLines={1}>
          {detail}
        </Text>
      </View>
    </PressableScale>
  );

  if (!inset) return card;

  return <View style={styles.root}>{card}</View>;
}

const styles = StyleSheet.create({
  root: {
    paddingHorizontal: gutter,
    paddingTop: space.md,
  },
  bentoCard: {
    flex: 1,
    padding: space.lg,
    borderRadius: radius.lg,
    justifyContent: "space-between",
    gap: space.md,
    minHeight: 132,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.sm,
  },
  iconTile: {
    width: 32,
    height: 32,
    borderRadius: radius.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  actionBadge: {
    width: 26,
    height: 26,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  body: {
    gap: 3,
    minWidth: 0,
  },
});

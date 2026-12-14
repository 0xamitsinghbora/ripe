import { useRouter } from "expo-router";
import { CheckIcon, DumbbellIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import PressableScale from "@/components/ui/PressableScale";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { useWorkoutSession } from "@/context/WorkoutSessionContext";
import { useWorkoutPlan } from "@/lib/db/hooks";
import { gutter, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { planToday } from "@/lib/workout/planToday";

/**
 * Today's session from the workout plan, as one line under the next meal:
 * what to train (or that it's done, or running). Opens the Workout tab, or
 * the running session. Nothing without a plan.
 */
export default function HomeWorkoutCard() {
  const router = useRouter();
  const { color } = useColors();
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
      ? "Workout in progress"
      : "Today's workout";
  // The count first: a long focus ("Chest, Back, Shoulders & Arms") is what gets cut.
  const detail = [`${day.exercises.length} exercises`, day.focus]
    .filter(Boolean)
    .join(" · ");

  return (
    <View style={styles.root}>
      <Surface padding="none">
        <PressableScale
          scaleTo={0.99}
          accessibilityRole="button"
          accessibilityLabel={`${label}: ${day.name}, ${detail}`}
          onPress={() => {
            if (running) resumeWorkout();
            else router.navigate("/app/(tabs)/workout");
          }}
          style={styles.row}
        >
          <View
            style={[
              styles.icon,
              today.done
                ? { backgroundColor: color("success"), borderColor: color("success") }
                : { borderColor: color("accent") },
            ]}
          >
            {today.done ? (
              <CheckIcon size={16} strokeWidth={2.5} color={color("onColor")} />
            ) : (
              <DumbbellIcon size={16} strokeWidth={2} color={color("accent")} />
            )}
          </View>
          <View style={styles.body}>
            <Text variant="overline" tone={today.done ? "success" : "accent"} numberOfLines={1}>
              {label}
            </Text>
            <Text variant="body" weight="500" numberOfLines={1}>
              {day.name}
            </Text>
            <Text variant="subhead" tone="textTertiary" numberOfLines={1}>
              {detail}
            </Text>
          </View>
        </PressableScale>
      </Surface>
    </View>
  );
}

const styles = StyleSheet.create({
  // Spaced like the next-meal card above it.
  root: {
    paddingHorizontal: gutter,
    paddingTop: space.md,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    minHeight: 64,
  },
  icon: {
    width: 32,
    height: 32,
    borderRadius: radius.full,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  body: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
});

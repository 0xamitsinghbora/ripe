import { ChevronUpIcon, DumbbellIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import Animated, { FadeInDown, FadeOutDown, ReduceMotion } from "react-native-reanimated";
import IconTile from "@/components/ui/IconTile";
import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import { useWorkoutSession } from "@/context/WorkoutSessionContext";
import { inkPanel } from "@/lib/ui/inkPanel";
import { continuousCurve, radius, shadowFor, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { currentExercise, upNext } from "@/lib/workout/liveSession";
import formatElapsed, { STALE_SESSION_SECONDS } from "@/lib/workout/utils/formatElapsed";

/**
 * TR-10: the workout in progress, above the capture bar on every tab. Says
 * where you are, and opens the workout again (or the rest, while resting).
 */
export default function ActiveWorkoutMiniBar() {
  const { activeSession, restTimer, resumeWorkout, isWorkoutModalVisible } = useWorkoutSession();
  const { scheme } = useColors();
  if (!activeSession || isWorkoutModalVisible) return null;

  const stale = activeSession.durationSeconds > STALE_SESSION_SECONDS;
  const next = upNext(activeSession, currentExercise(activeSession)?.instanceId);
  const name = next?.exercise.exerciseName;
  const status = stale
    ? "Not finished yet"
    : restTimer.active
      ? `Resting · ${formatElapsed(restTimer.remainingSeconds)}${name ? ` · then ${name}` : ""}`
      : next
        ? `Set ${next.number} of ${next.exercise.sets.length} · ${name}`
        : activeSession.exercises.length > 0
          ? "Every set done"
          : "No exercises yet";

  return (
    <Animated.View
      entering={FadeInDown.duration(220).reduceMotion(ReduceMotion.System)}
      exiting={FadeOutDown.duration(160).reduceMotion(ReduceMotion.System)}
      style={styles.wrap}
    >
      <PressableScale
        feedback="light"
        scaleTo={0.98}
        onPress={resumeWorkout}
        accessibilityRole="button"
        accessibilityLabel={`Open ${activeSession.title}. ${status}`}
        style={[
          styles.bar,
          continuousCurve,
          {
            backgroundColor: scheme === "dark" ? inkPanel.card : inkPanel.bg,
            boxShadow: shadowFor("card", scheme),
          },
        ]}
      >
        <IconTile family="train" icon={DumbbellIcon} size={36} />
        <View style={styles.text}>
          {/* Apart, so a long name is cut short and the clock never is. */}
          <View style={styles.title}>
            <Text variant="callout" weight="800" numberOfLines={1} color={inkPanel.text} style={styles.name}>
              {activeSession.title}
            </Text>
            {stale ? null : (
              <Text variant="callout" weight="800" numeric color={inkPanel.text}>
                {` · ${formatElapsed(activeSession.durationSeconds)}`}
              </Text>
            )}
          </View>
          <Text variant="caption" weight="500" numeric numberOfLines={1} color={inkPanel.soft}>
            {status}
          </Text>
        </View>
        <View style={[styles.chevron, { backgroundColor: inkPanel.control }]}>
          <ChevronUpIcon size={18} strokeWidth={2.2} color={inkPanel.text} />
        </View>
      </PressableScale>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginBottom: space.sm },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    borderRadius: radius.md,
    paddingVertical: 10,
    paddingStart: space.lg,
    paddingEnd: 10,
  },
  text: { flex: 1, minWidth: 0, gap: 2 },
  title: { flexDirection: "row", alignItems: "center" },
  name: { flexShrink: 1 },
  chevron: { width: 40, height: 40, borderRadius: radius.full, alignItems: "center", justifyContent: "center" },
});

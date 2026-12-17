import { ChevronUpIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import Animated, { FadeInDown, FadeOutDown, ReduceMotion } from "react-native-reanimated";
import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import { useWorkoutSession } from "@/context/WorkoutSessionContext";
import getShadow from "@/lib/ui/getShadow";
import { continuousCurve, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { isSetLogged } from "@/lib/workout/sessionTypes";
import formatElapsed, { STALE_SESSION_SECONDS } from "@/lib/workout/utils/formatElapsed";

/**
 * The workout in progress, docked above the tab bar so it never covers screen
 * content. A quiet surface card, not a call to action: the title, where you
 * are (sets done, or the rest countdown), and the running clock. A thin line
 * along the bottom edge fills as sets are checked off. Tap anywhere to reopen.
 */
export default function ActiveWorkoutMiniBar() {
  const { activeSession, restTimer, resumeWorkout, isWorkoutModalVisible } = useWorkoutSession();
  const { color } = useColors();

  if (!activeSession || isWorkoutModalVisible) return null;

  let total = 0;
  let done = 0;
  for (const ex of activeSession.exercises) {
    for (const s of ex.sets) {
      total++;
      if (isSetLogged(s)) done++;
    }
  }
  const progress = total > 0 ? done / total : 0;

  const stale = activeSession.durationSeconds > STALE_SESSION_SECONDS;
  const resting = !stale && restTimer.active && restTimer.remainingSeconds > 0;

  let status: string;
  let statusTone: "warning" | "accent" | "textSecondary";
  if (stale) {
    status = "Unfinished workout";
    statusTone = "warning";
  } else if (resting) {
    status = `Resting · ${formatElapsed(restTimer.remainingSeconds)}`;
    statusTone = "accent";
  } else if (total > 0) {
    status = `${done} of ${total} sets`;
    statusTone = "textSecondary";
  } else {
    status = `${activeSession.exercises.length} exercises`;
    statusTone = "textSecondary";
  }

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
        accessibilityLabel={`Resume ${activeSession.title}, ${status}`}
        style={[
          styles.card,
          { backgroundColor: color("surfaceRaised"), borderColor: color("border") },
          getShadow("floating"),
        ]}
      >
        <View style={styles.row}>
          <View style={styles.text}>
            <Text variant="subhead" weight="600" numberOfLines={1}>
              {activeSession.title}
            </Text>
            <Text variant="caption" tone={statusTone} numeric numberOfLines={1}>
              {status}
            </Text>
          </View>
          {!stale && (
            <Text variant="headline" numeric numberOfLines={1} style={styles.clock}>
              {formatElapsed(activeSession.durationSeconds)}
            </Text>
          )}
          <ChevronUpIcon size={18} strokeWidth={2} color={color("textTertiary")} />
        </View>

        <View style={[styles.track, { backgroundColor: color("fill") }]}>
          <View
            style={[styles.fill, { width: `${progress * 100}%`, backgroundColor: color("accent") }]}
          />
        </View>
      </PressableScale>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginBottom: space.sm,
  },
  card: {
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    ...continuousCurve,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    paddingStart: space.lg,
    paddingEnd: space.md,
    paddingVertical: space.md,
  },
  text: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  clock: {
    fontWeight: "600",
    flexShrink: 0,
  },
  // Inset so it needs no clipping (clipping would cut the shadow).
  track: {
    position: "absolute",
    left: space.lg,
    right: space.lg,
    bottom: 0,
    height: 2,
    borderTopLeftRadius: radius.full,
    borderTopRightRadius: radius.full,
    overflow: "hidden",
  },
  fill: {
    height: 2,
  },
});

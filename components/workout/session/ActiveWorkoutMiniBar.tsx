import { ChevronUpIcon } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import Animated, {
  FadeInDown,
  FadeOutDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { useEffect } from "react";
import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import { useWorkoutSession } from "@/context/WorkoutSessionContext";
import { useTranslation } from "@/lib/i18n";
import getShadow from "@/lib/ui/getShadow";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import formatElapsed, { STALE_SESSION_SECONDS } from "@/lib/workout/utils/formatElapsed";

/**
 * Hevy-style floating pill for a workout in progress. Rendered by the tab bar,
 * directly above it, so it never covers screen content.
 */
export default function ActiveWorkoutMiniBar() {
  const { activeSession, resumeWorkout, isWorkoutModalVisible } = useWorkoutSession();
  const { color } = useColors();
  const { t } = useTranslation();

  if (!activeSession || isWorkoutModalVisible) return null;

  const stale = activeSession.durationSeconds > STALE_SESSION_SECONDS;
  const subtitle = stale
    ? t("workoutPill.unfinished")
    : `${formatElapsed(activeSession.durationSeconds)} · ${t("workoutPill.exercises", {
        count: activeSession.exercises.length,
      })}`;

  return (
    <Animated.View entering={FadeInDown.duration(220)} exiting={FadeOutDown.duration(160)}>
      <PressableScale
        feedback="light"
        onPress={resumeWorkout}
        accessibilityRole="button"
        accessibilityLabel={`${t("workoutPill.resume")} ${activeSession.title}`}
        style={[styles.pill, { backgroundColor: color("accent") }, getShadow("floating")]}
      >
        <LiveDot color={stale ? color("warning") : color("onAccent")} animate={!stale} />
        <View style={styles.text}>
          <Text variant="subhead" tone="onAccent" style={styles.title} numberOfLines={1}>
            {activeSession.title}
          </Text>
          <Text variant="caption" color={color("onAccent", 0.65)} numeric numberOfLines={1}>
            {subtitle}
          </Text>
        </View>
        <View style={[styles.resume, { backgroundColor: color("onAccent", 0.14) }]}>
          <Text variant="caption" tone="onAccent">
            {t("workoutPill.resume")}
          </Text>
          <ChevronUpIcon size={14} color={color("onAccent")} />
        </View>
      </PressableScale>
    </Animated.View>
  );
}

function LiveDot({ color, animate }: { color: string; animate: boolean }) {
  const reduceMotion = useReducedMotion();
  const opacity = useSharedValue(1);
  useEffect(() => {
    if (!animate || reduceMotion) return;
    opacity.value = withRepeat(withTiming(0.35, { duration: 900 }), -1, true);
  }, [animate, reduceMotion, opacity]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return <Animated.View style={[styles.dot, { backgroundColor: color }, style]} />;
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    paddingStart: space.lg,
    paddingEnd: space.sm,
    paddingVertical: space.sm,
    borderRadius: radius.full,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: radius.full,
  },
  text: {
    flex: 1,
  },
  title: {
    fontWeight: "600",
  },
  resume: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: radius.full,
  },
});

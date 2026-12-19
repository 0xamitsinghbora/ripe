import { ChevronDownIcon } from "lucide-react-native";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { Gesture, GestureDetector, GestureHandlerRootView } from "react-native-gesture-handler";
import Animated, { FadeIn, FadeOut, ReduceMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";
import PressableScale from "@/components/ui/PressableScale";
import ProgressRing from "@/components/ui/ProgressRing";
import Text from "@/components/ui/Text";
import { useWorkoutSession } from "@/context/WorkoutSessionContext";
import useWeightUnit from "@/lib/units/useWeightUnit";
import { inkPanel } from "@/lib/ui/inkPanel";
import { continuousCurve, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import type { UpNext } from "@/lib/workout/liveSession";
import { setText } from "@/lib/workout/sessionLog";
import formatElapsed from "@/lib/workout/utils/formatElapsed";

const SWIPE_DISTANCE = 60;

type Props = { next: UpNext; onMinimise: () => void };

/** TR-07: rest, large enough to read from the floor. Goes away by itself at zero. */
export default function RestView({ next, onMinimise }: Props) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const { color } = useColors();
  const unit = useWeightUnit();
  const { restTimer, adjustRestTimer, skipRestTimer } = useWorkoutSession();
  const { remainingSeconds, totalSeconds } = restTimer;
  const swipe = Gesture.Pan()
    .activeOffsetY(20)
    .onEnd((event) => {
      if (event.translationY > SWIPE_DISTANCE) scheduleOnRN(onMinimise);
    });

  return (
    <Animated.View
      entering={FadeIn.duration(180).reduceMotion(ReduceMotion.System)}
      exiting={FadeOut.duration(180).reduceMotion(ReduceMotion.System)}
      style={[StyleSheet.absoluteFill, { backgroundColor: color("bg"), paddingTop: insets.top }]}
      accessibilityViewIsModal
    >
      {/* Below the status bar: this window keeps the icon colour it opened with. */}
      <View style={[styles.panel, continuousCurve, { backgroundColor: inkPanel.bg }]}>
        <GestureHandlerRootView style={styles.flex}>
          <GestureDetector gesture={swipe}>
            <View style={[styles.body, { paddingBottom: insets.bottom + space.xl }]}>
              <PressableScale
                accessibilityRole="button"
                accessibilityLabel="Back to the exercise"
                onPress={onMinimise}
                style={[styles.down, { backgroundColor: inkPanel.control }]}
              >
                <ChevronDownIcon size={20} strokeWidth={2.2} color={inkPanel.text} />
              </PressableScale>

              <View style={[styles.middle, height < 700 && styles.middleSmall]}>
                <Text variant="body" weight="700" color={inkPanel.soft}>
                  Rest
                </Text>
                <ProgressRing
                  size={220}
                  strokeWidth={12}
                  progress={totalSeconds > 0 ? remainingSeconds / totalSeconds : 0}
                  color={inkPanel.text}
                  trackColor={inkPanel.control}
                >
                  <Text
                    variant="hero"
                    numeric
                    color={inkPanel.text}
                    accessibilityRole="timer"
                    maxFontSizeMultiplier={1}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    style={styles.time}
                  >
                    {formatElapsed(remainingSeconds)}
                  </Text>
                </ProgressRing>
                <View style={styles.adjust}>
                  {(
                    [
                      ["−15 s", -15, "15 seconds less"],
                      ["+30 s", 30, "30 seconds more"],
                    ] as const
                  ).map(([label, seconds, hint]) => (
                    <PressableScale
                      key={label}
                      feedback="selection"
                      accessibilityRole="button"
                      accessibilityLabel={hint}
                      onPress={() => {
                        adjustRestTimer(seconds);
                      }}
                      style={[styles.pill, { backgroundColor: inkPanel.control }]}
                    >
                      <Text weight="700" numeric color={inkPanel.text}>
                        {label}
                      </Text>
                    </PressableScale>
                  ))}
                </View>
              </View>

              <View style={[styles.next, { backgroundColor: inkPanel.card }]} accessible>
                <Text variant="caption" weight="600" color={inkPanel.soft} numeric>
                  {`Up next, set ${next.number} of ${next.exercise.sets.length}`}
                </Text>
                <Text variant="headline" weight="800" color={inkPanel.text}>
                  {next.exercise.exerciseName}
                </Text>
                <Text variant="callout" weight="500" color={inkPanel.soft} numeric>
                  {setText(next.set, next.exercise, unit)}
                </Text>
              </View>
              <PressableScale
                feedback="light"
                accessibilityRole="button"
                onPress={skipRestTimer}
                style={[styles.skip, { backgroundColor: inkPanel.text }]}
              >
                <Text weight="700" color={inkPanel.bg}>
                  Skip rest
                </Text>
              </PressableScale>
            </View>
          </GestureDetector>
        </GestureHandlerRootView>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  panel: { flex: 1, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, overflow: "hidden" },
  body: { flex: 1, paddingTop: space.lg, paddingHorizontal: space["2xl"], gap: space.md },
  down: { width: 44, height: 44, borderRadius: radius.full, alignItems: "center", justifyContent: "center" },
  middle: { flex: 1, alignItems: "center", justifyContent: "center", gap: space.xl },
  middleSmall: { gap: space.md },
  time: { maxWidth: 170 },
  adjust: { flexDirection: "row", gap: space.md },
  pill: { minHeight: 48, paddingHorizontal: space["2xl"], borderRadius: radius.full, justifyContent: "center" },
  next: { borderRadius: radius.md, padding: space.lg, gap: 2 },
  skip: { minHeight: 56, borderRadius: radius.lg, alignItems: "center", justifyContent: "center" },
});

import { StyleSheet } from "react-native";
import Animated, { FadeInDown, FadeOutDown, ReduceMotion } from "react-native-reanimated";
import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import { useWorkoutSession } from "@/context/WorkoutSessionContext";
import { inkPanel } from "@/lib/ui/inkPanel";
import { continuousCurve, radius, shadowFor, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import formatElapsed from "@/lib/workout/utils/formatElapsed";

/** Rest made small, so the next exercise can be looked at meanwhile. Tap to make it large again. */
export default function RestTimerBar({ onExpand }: { onExpand: () => void }) {
  const { restTimer, skipRestTimer } = useWorkoutSession();
  const { scheme } = useColors();
  const time = formatElapsed(restTimer.remainingSeconds);
  return (
    <Animated.View
      entering={FadeInDown.duration(200).reduceMotion(ReduceMotion.System)}
      exiting={FadeOutDown.duration(160).reduceMotion(ReduceMotion.System)}
      style={[styles.bar, continuousCurve, { backgroundColor: inkPanel.card, boxShadow: shadowFor("card", scheme) }]}
    >
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={`Resting, ${time} left`}
        accessibilityHint="Shows the rest timer large"
        onPress={onExpand}
        style={styles.main}
      >
        <Text variant="callout" weight="600" color={inkPanel.soft}>
          Resting
        </Text>
        <Text variant="title2" weight="800" numeric color={inkPanel.text}>
          {time}
        </Text>
      </PressableScale>
      <PressableScale
        feedback="light"
        accessibilityRole="button"
        onPress={skipRestTimer}
        style={[styles.skip, { backgroundColor: inkPanel.control }]}
      >
        <Text variant="callout" color={inkPanel.text}>
          Skip rest
        </Text>
      </PressableScale>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", alignItems: "center", gap: space.md, padding: space.sm, borderRadius: radius.md },
  main: { flex: 1, minHeight: 44, flexDirection: "row", alignItems: "center", gap: space.md, paddingStart: space.sm },
  skip: { minHeight: 44, paddingHorizontal: space.lg, borderRadius: radius.full, justifyContent: "center" },
});

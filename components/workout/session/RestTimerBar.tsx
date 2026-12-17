import React, { useEffect, useRef } from "react";
import { StyleSheet, View } from "react-native";
import { XIcon } from "lucide-react-native";
import Animated, { FadeInDown, FadeOutDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import { useWorkoutSession } from "@/context/WorkoutSessionContext";
import getShadow from "@/lib/ui/getShadow";
import { haptic } from "@/lib/ui/haptics";
import { radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import formatElapsed from "@/lib/workout/utils/formatElapsed";

/**
 * Floating rest timer (Hevy): black pill with the countdown, a progress line,
 * −15s / +30s and skip. Buzzes when rest is over.
 */
export default function RestTimerBar() {
  const { restTimer, adjustRestTimer, skipRestTimer } = useWorkoutSession();
  const { color } = useColors();
  const insets = useSafeAreaInsets();
  const total = useRef(restTimer.remainingSeconds);
  const wasActive = useRef(false);

  const active = restTimer.active && restTimer.remainingSeconds > 0;

  useEffect(() => {
    if (active && !wasActive.current) total.current = restTimer.remainingSeconds;
    if (restTimer.remainingSeconds > total.current) total.current = restTimer.remainingSeconds;
    if (!active && wasActive.current && restTimer.remainingSeconds <= 0) haptic.success();
    wasActive.current = active;
  }, [active, restTimer.remainingSeconds]);

  if (!active) return null;

  const progress = total.current > 0 ? restTimer.remainingSeconds / total.current : 0;
  const onAccent = color("onAccent");

  return (
    <Animated.View
      entering={FadeInDown.duration(200)}
      exiting={FadeOutDown.duration(160)}
      style={[styles.container, { bottom: insets.bottom + space.lg }]}
    >
      <View style={[styles.bar, { backgroundColor: color("accent") }, getShadow("floating")]}>
        <View style={styles.text}>
          <Text variant="caption" color={color("onAccent", 0.65)} numberOfLines={1}>
            Rest
            {restTimer.exerciseName ? ` · ${restTimer.exerciseName}` : ""}
          </Text>
          <Text variant="title2" tone="onAccent" numeric>
            {formatElapsed(restTimer.remainingSeconds)}
          </Text>
        </View>

        {(
          [
            ["−15", -15, "Subtract 15 seconds"],
            ["+30", 30, "Add 30 seconds"],
          ] as const
        ).map(([label, delta, a11y]) => (
          <PressableScale hitSlop={4}
            key={label}
            feedback="selection"
            accessibilityLabel={a11y}
            onPress={() => {
              adjustRestTimer(delta);
            }}
            style={[styles.chip, { backgroundColor: color("onAccent", 0.14) }]}
          >
            <Text
              variant="subhead"
              tone="onAccent"
              numeric
              numberOfLines={1}
              maxFontSizeMultiplier={1.2}
              style={styles.semibold}
            >
              {label}
            </Text>
          </PressableScale>
        ))}

        <PressableScale hitSlop={4}
          feedback="light"
          accessibilityLabel="Skip rest"
          onPress={skipRestTimer}
          style={[styles.chip, styles.skip, { backgroundColor: color("onAccent", 0.14) }]}
        >
          <XIcon size={18} color={onAccent} />
        </PressableScale>

        <View style={[styles.track, { backgroundColor: color("onAccent", 0.15) }]}>
          <View style={[styles.fill, { width: `${progress * 100}%`, backgroundColor: color("success") }]} />
        </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: "absolute",
    left: space.lg,
    right: space.lg,
    zIndex: 9999,
  },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    paddingStart: space.lg,
    paddingEnd: space.sm,
    paddingVertical: space.md,
    borderRadius: radius.lg,
    overflow: "hidden",
  },
  text: {
    flex: 1,
    minWidth: 0,
  },
  chip: {
    height: 40,
    minWidth: 52,
    paddingHorizontal: space.md,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  skip: {
    minWidth: 40,
    paddingHorizontal: 0,
  },
  semibold: {
    fontWeight: "600",
  },
  track: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: 3,
  },
  fill: {
    height: "100%",
  },
});

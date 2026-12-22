import { useEffect } from "react";
import { Pressable, StyleSheet } from "react-native";
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { haptic } from "@/lib/ui/haptics";
import { duration, minTouch } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

type Props = {
  value: boolean;
  onValueChange?: (value: boolean) => void;
  disabled?: boolean;
  /** Fire subtle selection haptic on toggle. Defaults to true. */
  haptics?: boolean;
  accessibilityLabel?: string;
  testID?: string;
};

const WIDTH = 48;
const HEIGHT = 28;
const THUMB = 20;
const INSET = (HEIGHT - THUMB) / 2;

/** 48 × 28: ink when on, grey when off. */
export default function Switch({ value, onValueChange, disabled, haptics = true, accessibilityLabel, testID }: Props) {
  const { color, scheme } = useColors();
  const reduceMotion = useReducedMotion();
  const progress = useSharedValue(value ? 1 : 0);

  useEffect(() => {
    const to = value ? 1 : 0;
    progress.set(reduceMotion ? to : withTiming(to, { duration: duration.fast }));
  }, [value, reduceMotion, progress]);

  const off = color("switchOff");
  // In dark mode "accent" is near-white, so a dark thumb inside it reads inverted.
  // Use the semantic success tone with a white thumb for unmistakable ON state.
  const on = scheme === "dark" ? color("success") : color("accent");
  const thumbOn = scheme === "dark" ? color("white") : color("onAccent");
  const thumbOff = color("white");
  const track = useAnimatedStyle(() => ({ backgroundColor: interpolateColor(progress.get(), [0, 1], [off, on]) }));
  const thumb = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(progress.get(), [0, 1], [thumbOff, thumbOn]),
    transform: [{ translateX: progress.get() * (WIDTH - THUMB - 2 * INSET) }],
  }));

  return (
    <Pressable
      testID={testID}
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value, disabled: Boolean(disabled) }}
      disabled={disabled}
      hitSlop={(minTouch - HEIGHT) / 2}
      onPress={() => {
        if (haptics) haptic.selection();
        onValueChange?.(!value);
      }}
      style={disabled ? styles.disabled : undefined}
    >
      <Animated.View style={[styles.track, track]}>
        <Animated.View style={[styles.thumb, thumb]} />
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  disabled: { opacity: 0.4 },
  track: { width: WIDTH, height: HEIGHT, borderRadius: HEIGHT / 2, padding: INSET },
  thumb: { width: THUMB, height: THUMB, borderRadius: THUMB / 2 },
});

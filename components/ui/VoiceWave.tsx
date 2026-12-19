import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { radius } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

/** Resting heights of the waveform's bars. */
const BARS = [10, 18, 30, 22, 36, 16, 28, 12, 24, 34, 14, 20, 8];
const BAR_MS = 420;

function WaveBar({ height, index, moving }: { height: number; index: number; moving: boolean }) {
  const { color } = useColors();
  const scale = useSharedValue(1);
  useEffect(() => {
    if (moving) {
      scale.set(
        withDelay(index * 60, withRepeat(withTiming(0.35, { duration: BAR_MS, easing: Easing.inOut(Easing.quad) }), -1, true)),
      );
    } else {
      cancelAnimation(scale);
      scale.set(withTiming(0.35, { duration: 150 }));
    }
    return () => {
      cancelAnimation(scale);
    };
  }, [index, moving, scale]);
  const style = useAnimatedStyle(() => ({ transform: [{ scaleY: scale.get() }] }));
  return <Animated.View style={[styles.bar, { height, backgroundColor: color("text") }, style]} />;
}

/** The moving bars under what is being said. Still under reduced motion. */
export default function VoiceWave({ active }: { active: boolean }) {
  const reduceMotion = useReducedMotion();
  return (
    <View style={styles.wave} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {BARS.map((height, i) => (
        <WaveBar key={i} height={height} index={i} moving={active && !reduceMotion} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wave: { height: 40, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4 },
  bar: { width: 5, borderRadius: radius.full },
});

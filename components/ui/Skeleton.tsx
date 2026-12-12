import { useEffect } from "react";
import { StyleSheet, type StyleProp, type ViewStyle } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import useColors from "@/lib/ui/useColors";
import { radius } from "@/lib/ui/tokens";

type Props = {
  style?: StyleProp<ViewStyle>;
};

/**
 * Loading placeholder: a flat block on `fill` that gently pulses. No gradient
 * shimmer — matches the layout it stands in for.
 */
export default function Skeleton({ style }: Props) {
  const { color } = useColors();
  const reduceMotion = useReducedMotion();
  const opacity = useSharedValue(1);

  useEffect(() => {
    if (reduceMotion) return;
    opacity.value = withRepeat(
      withTiming(0.45, { duration: 900, easing: Easing.inOut(Easing.ease) }),
      -1,
      true,
    );
    return () => {
      cancelAnimation(opacity);
    };
  }, [opacity, reduceMotion]);

  const pulse = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return <Animated.View style={[styles.base, { backgroundColor: color("fill") }, pulse, style]} />;
}

const styles = StyleSheet.create({
  base: {
    borderRadius: radius.sm,
    overflow: "hidden",
  },
});

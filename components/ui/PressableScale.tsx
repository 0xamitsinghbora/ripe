import { haptic } from "@/lib/ui/haptics";
import { pressScale, spring } from "@/lib/ui/tokens";
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from "react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type Props = Omit<PressableProps, "style"> & {
  style?: StyleProp<ViewStyle>;
  /** Haptic fired on press. Defaults to none (rows, cards). */
  feedback?: keyof typeof haptic | "none";
  /** How far it shrinks while pressed. */
  scaleTo?: number;
};

/**
 * Shared press feedback: a quick spring down to 0.97 and back. Wrap anything
 * tappable that isn't a Button — rows, cards, chips, tiles.
 */
export default function PressableScale({
  style,
  feedback = "none",
  scaleTo = pressScale,
  onPressIn,
  onPressOut,
  onPress,
  disabled,
  ...rest
}: Props) {
  const reduceMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <AnimatedPressable
      {...rest}
      disabled={disabled}
      onPressIn={(e) => {
        if (!reduceMotion) scale.value = withSpring(scaleTo, spring.snappy);
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        scale.value = withSpring(1, spring.snappy);
        onPressOut?.(e);
      }}
      onPress={(e) => {
        if (feedback !== "none") haptic[feedback]();
        onPress?.(e);
      }}
      style={[animatedStyle, disabled ? { opacity: 0.5 } : null, style]}
    />
  );
}

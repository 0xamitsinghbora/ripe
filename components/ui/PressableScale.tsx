import { haptic } from "@/lib/ui/haptics";
import { pressOpacity, pressScale, spring } from "@/lib/ui/tokens";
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
  /** Opacity while pressed. */
  opacityTo?: number;
};

/**
 * Shared press feedback: a quick scale + opacity spring and back. Wrap anything
 * tappable that isn't a Button — rows, cards, chips, tiles.
 */
export default function PressableScale({
  style,
  feedback = "none",
  scaleTo = pressScale,
  opacityTo = pressOpacity,
  onPressIn,
  onPressOut,
  onPress,
  disabled,
  ...rest
}: Props) {
  const reduceMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const opacity = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.get() }],
    opacity: opacity.get(),
  }));

  return (
    <AnimatedPressable
      pressRetentionOffset={16}
      {...rest}
      disabled={disabled}
      onPressIn={(e) => {
        if (disabled) return;
        if (!reduceMotion) scale.set(withSpring(scaleTo, spring.snappy));
        opacity.set(withSpring(opacityTo, spring.snappy));
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        scale.set(withSpring(1, spring.snappy));
        opacity.set(withSpring(1, spring.snappy));
        onPressOut?.(e);
      }}
      onPress={(e) => {
        if (disabled) return;
        if (feedback !== "none") haptic[feedback]();
        onPress?.(e);
      }}
      style={[animatedStyle, disabled ? { opacity: 0.5 } : null, style]}
    />
  );
}

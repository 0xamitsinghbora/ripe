import Text from "@/components/workout/ui/Text";
import getColor from "@/lib/ui/getColor";
import React from "react";
import {
  Pressable,
  PressableProps,
  StyleProp,
  StyleSheet,
  TextStyle,
  ViewStyle,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { haptic } from "@/lib/ui/haptics";
import useThemedStyles from "@/lib/ui/useThemedStyles";
import useLegacyColor from "@/lib/ui/useLegacyColor";
import { minTouch, pressOpacity, pressScale, radius, space, spring } from "@/lib/ui/tokens";

type ButtonVariant =
  | "primary"
  | "secondary"
  | "outline"
  | "ghost"
  | "destructive";

type ButtonProps = {
  variant?: ButtonVariant;
  children?: React.ReactNode;
  containerStyle?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  pressableStyle?: StyleProp<ViewStyle>;
  text?: boolean;
} & Omit<PressableProps, "style">

export default function Button({
  variant = "primary",
  children,
  containerStyle,
  pressableStyle,
  textStyle,
  text = true,
  onPress,
  onPressIn,
  onPressOut,
  disabled,
  ...props
}: ButtonProps) {
  const getColor = useLegacyColor();
  const styles = useThemedStyles(makeStyles);
  const reduceMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const opacity = useSharedValue(1);
  const scaleTarget = variant === "ghost" ? 0.985 : pressScale;

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.get() }],
    opacity: opacity.get(),
  }));

  const rippleColor =
    variant === "primary"
      ? getColor("bg", 0.25)
      : variant === "secondary"
      ? getColor("text", 0.1)
      : variant === "destructive"
      ? getColor("bg", 0.25)
      : getColor("fill");

  return (
    <Animated.View style={[styles.wrapperView, animatedStyle, disabled ? styles.disabled : null, containerStyle]}>
      <Pressable
        pressRetentionOffset={16}
        style={[styles.baseButton, styles[`${variant}Button`], pressableStyle]}
        android_ripple={{ color: rippleColor }}
        disabled={disabled}
        onPressIn={(e) => {
          if (disabled) return;
          if (!reduceMotion) scale.set(withSpring(scaleTarget, spring.snappy));
          opacity.set(withSpring(pressOpacity, spring.snappy));
          onPressIn?.(e);
        }}
        onPressOut={(e) => {
          scale.set(withSpring(1, spring.snappy));
          opacity.set(withSpring(1, spring.snappy));
          onPressOut?.(e);
        }}
        onPress={
          onPress &&
          ((e) => {
            if (disabled) return;
            if (variant === "primary" || variant === "secondary" || variant === "outline") haptic.light();
            onPress(e);
          })
        }
        {...props}
      >
        {text ? (
          <Text style={[styles.baseText, styles[`${variant}Text`], textStyle]}>
            {children}
          </Text>
        ) : (
          children
        )}
      </Pressable>
    </Animated.View>
  );
}

const makeStyles = () =>
  StyleSheet.create({
  wrapperView: {
    overflow: "hidden",
    borderRadius: radius.sm,
  },
  disabled: {
    opacity: 0.5,
  },
  baseButton: {
    minHeight: minTouch,
    padding: space.md,
    borderRadius: radius.sm,
    justifyContent: "center",
    alignItems: "center",
  },
  primaryButton: {
    backgroundColor: getColor("accent"),
  },
  secondaryButton: {
    backgroundColor: getColor("border"),
  },
  outlineButton: {
    borderWidth: 1,
    borderColor: getColor("border"),
    backgroundColor: getColor("bg"),
  },
  ghostButton: {
    backgroundColor: "transparent",
  },
  destructiveButton: {
    backgroundColor: getColor("danger"),
  },

  baseText: {
    textAlign: "center",
    fontWeight: 600,
  },
  primaryText: {
    color: getColor("onAccent"),
  },
  secondaryText: {
    color: getColor("text"),
  },
  outlineText: {
    color: getColor("text"),
  },
  ghostText: {
    color: getColor("text"),
  },
  destructiveText: {
    color: getColor("onColor"),
  },
});

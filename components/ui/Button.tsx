import { families, minTouch, pressOpacity, pressScale, radius, space, spring } from "@/lib/ui/tokens";
import React, { useEffect, useMemo } from "react";
import useColors from "@/lib/ui/useColors";
import { haptic } from "@/lib/ui/haptics";
import {
  Pressable,
  PressableProps,
  PressableStateCallbackType,
  StyleSheet,
  ViewStyle,
  TextStyle,
} from "react-native";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  useReducedMotion,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import Text, { TextProps } from "./Text";

type Variant =
  | "primary"
  | "secondary"
  | "ghost"
  | "outline"
  | "text"
  | "base"
  | "destructive";
type Size = "sm" | "md" | "lg" | "base";

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** Faint enough to read as "not yet": at 0.5 a black pill turned a muddy grey that looked broken. */
const DISABLED_OPACITY = 0.3;

type Props = {
  variant?: Variant;
  /** Light haptic on press. Defaults on for primary/secondary/outline/destructive. */
  haptics?: boolean;
  size?: Size;
  icon?: React.ReactNode;
  textProps?: Omit<TextProps, "children">;
  children?:
    | React.ReactNode
    | ((state: PressableStateCallbackType) => React.ReactNode);
} & Omit<PressableProps, "children">;

export default function Button({
  variant = "primary",
  size = "md",
  haptics,
  icon,
  children,
  textProps,
  style: incomingStyle,
  onPress,
  onPressIn,
  onPressOut,
  disabled,
  ...restPressable
}: Props) {
  const isFunctionChild = typeof children === "function";
  const childArray = isFunctionChild ? [] : React.Children.toArray(children);
  const shouldWrapInText =
    !isFunctionChild &&
    childArray.length > 0 &&
    childArray.every((c) => typeof c === "string" || typeof c === "number");
  const { color, scheme } = useColors();
  const reduceMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const opacity = useSharedValue(1);
  const disabledOpacity = useSharedValue(
    disabled && variant !== "primary" && variant !== "destructive" ? DISABLED_OPACITY : 1,
  );
  const animatedStyle = useAnimatedStyle(
    () => ({
      transform: [{ scale: scale.get() }],
      opacity: disabledOpacity.get() * opacity.get(),
    }),
    []
  );

  const variantStyles = useMemo<
    Record<Variant, { container?: ViewStyle; text?: TextStyle }>
  >(
    () => ({
      // The brand moment: the one thing to do next is persimmon.
      primary: {
        container: {
          backgroundColor: color("accent"),
        },
        text: {
          color: color("onAccent"),
        },
      },
      secondary: {
        container: {
          backgroundColor: color("fill"),
        },
        text: {
          color: color("text"),
        },
      },
      ghost: {},
      outline: {
        // A quiet raised button: surface on the screen ground with a hairline,
        // not a hard black wireframe border.
        container: {
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: color("border"),
          backgroundColor: color("surface"),
        },
        text: {
          color: color("text"),
        },
      },
      text: {
        container: {
          height: "auto",
          minHeight: minTouch,
          paddingHorizontal: 0,
        },
        // A link: brand color carries the affordance, so no underline.
        text: {
          color: color("accent"),
          fontWeight: "600",
        },
      },
      base: {
        container: {
          borderRadius: undefined,
          justifyContent: undefined,
          alignItems: undefined,
          paddingHorizontal: undefined,
        },
        text: {
          fontWeight: undefined,
        },
      },
      destructive: {
        container: {
          backgroundColor: color("danger"),
        },
        text: {
          // Dark danger is pale rose: white would vanish on it, so use the rose family's deep tint.
          color: scheme === "dark" ? families.dark.protein.tint : color("onColor"),
        },
      },
    }),
    [color, scheme],
  );

  const sizeStyles: Record<
    Size,
    {
      container?: ViewStyle;
      text?: TextStyle;
      textDefaults?: Partial<TextProps>;
    }
  > = {
    sm: {
      container: {
        minHeight: 40,
        paddingVertical: 6,
      },
      textDefaults: {
        variant: "subhead",
      },
    },
    md: {
      container: {
        minHeight: 52,
        paddingVertical: space.sm,
      },
      textDefaults: {
        variant: "body",
      },
    },
    lg: {
      container: {
        minHeight: 58,
        paddingVertical: 10,
      },
      textDefaults: {
        variant: "headline",
      },
    },
    base: {},
  };

  // A filled button that's off goes quiet in neutral tones: faded brand
  // orange over the dark canvas read as a broken, muddy brown.
  const filledOff = disabled === true && (variant === "primary" || variant === "destructive");
  const variantStyle = filledOff
    ? {
        container: { backgroundColor: color("fill") },
        text: { color: color("textTertiary") },
      }
    : variantStyles[variant];
  const sizeStyle = sizeStyles[size];

  const composedContainerStyle: PressableProps["style"] =
    typeof incomingStyle === "function"
      ? (state) => [
          animatedStyle,
          styles.baseContainer,
          sizeStyle.container,
          variantStyle.container,
          incomingStyle(state),
        ]
      : [
          animatedStyle,
          styles.baseContainer,
          sizeStyle.container,
          variantStyle.container,
          incomingStyle,
        ];

  const defaultTextPropsFromSize = sizeStyle.textDefaults ?? {};
  const composedTextStyle = [
    styles.baseText,
    variantStyle.text,
    sizeStyle.text,
    textProps?.style,
  ] as TextProps["style"];

  const MIN_PRESS_IN_MS = 100;
  const pressStartRef = React.useRef<number | null>(null);
  const outTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearOutTimer = () => {
    if (outTimerRef.current) {
      clearTimeout(outTimerRef.current);
      outTimerRef.current = null;
    }
  };

  const scheduleReleaseAnimation = (elapsedSincePressStart: number) => {
    clearOutTimer();
    const wait = Math.max(0, MIN_PRESS_IN_MS - elapsedSincePressStart);
    outTimerRef.current = setTimeout(() => {
      scale.set(withSpring(1, spring.snappy));
      opacity.set(withSpring(1, spring.snappy));
      outTimerRef.current = null;
    }, wait);
  };

  const handlePressIn: NonNullable<PressableProps["onPressIn"]> = (e) => {
    if (disabled) return;
    onPressIn?.(e);
    clearOutTimer();
    pressStartRef.current = Date.now();
    if (!reduceMotion) scale.set(withSpring(pressScale, spring.snappy));
    opacity.set(withSpring(pressOpacity, spring.snappy));
  };

  const handlePressOut: NonNullable<PressableProps["onPressOut"]> = (e) => {
    if (disabled) return;
    onPressOut?.(e);
    const now = Date.now();
    const elapsed = pressStartRef.current
      ? now - pressStartRef.current
      : MIN_PRESS_IN_MS;
    scheduleReleaseAnimation(elapsed);
  };

  const wantsHaptics =
    haptics ?? ["primary", "secondary", "outline", "destructive"].includes(variant);

  const handlePress: NonNullable<PressableProps["onPress"]> = (e) => {
    if (disabled) return;
    if (wantsHaptics) haptic.light();
    onPress?.(e);
    const now = Date.now();
    const elapsed = pressStartRef.current
      ? now - pressStartRef.current
      : MIN_PRESS_IN_MS;
    scheduleReleaseAnimation(elapsed);
  };

  useEffect(() => {
    disabledOpacity.set(withTiming(disabled && !filledOff ? DISABLED_OPACITY : 1));
  }, [disabled, filledOff, disabledOpacity]);

  useEffect(() => {
    return () => {
      clearOutTimer();
    };
  }, []);

  return (
    <AnimatedPressable
      // `sm` is 40dp tall; pad the touch area to the 48dp minimum.
      hitSlop={size === "sm" ? (minTouch - 40) / 2 : undefined}
      pressRetentionOffset={16}
      {...restPressable}
      disabled={disabled}
      onPress={handlePress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      style={composedContainerStyle}
    >
      {shouldWrapInText ? (
        <>
          {icon}
          <Text
            {...defaultTextPropsFromSize}
            {...textProps}
            style={composedTextStyle}
          >
            {children}
          </Text>
        </>
      ) : (
        children
      )}
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  baseContainer: {
    flexDirection: "row",
    gap: space.sm,
    // A soft rectangle, not a capsule: pills are for chips. Pair with continuous curve.
    borderRadius: radius.md,
    borderCurve: "continuous",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: space.lg,
  },
  baseText: {
    fontWeight: "600",
    textAlign: "center",
  },
});

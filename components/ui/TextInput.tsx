import Surface from "./Surface";
import React, { useEffect, useImperativeHandle, useRef } from "react";
import {
  FocusEvent,
  BlurEvent,
  TextInput as RNTextInput,
  StyleSheet,
  Platform,
  TextInputProps,
  Keyboard,
  StyleProp,
  ViewStyle,
  View,
} from "react-native";
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import Text from "./Text";
import Button from "./Button";
import useColors from "@/lib/ui/useColors";
import { minTouch, radius, space, typeScale } from "@/lib/ui/tokens";
import { fontFamilyFor } from "@/lib/ui/fonts";

const AnimatedCard = Animated.createAnimatedComponent(Surface);
const AnimatedText = Animated.createAnimatedComponent(Text);

export type TextInputHandle = {
  focus: () => void;
  flashError: () => void;
};

type Props = {
  ref?: React.Ref<TextInputHandle>;
  label?: string;
  suffix?: string;
  containerStyle?: StyleProp<ViewStyle>;
  cardStyle?: StyleProp<ViewStyle>;
} & TextInputProps;

export default function TextInput({
  ref,
  label,
  suffix,
  containerStyle,
  cardStyle,
  style,
  pointerEvents,
  ...props
}: Props) {
  const { color } = useColors();
  const textInputRef = useRef<RNTextInput>(null);
  const focused = useSharedValue(0);
  const shake = useSharedValue(0);
  const error = useSharedValue(0);

  const handleFocus = (e: FocusEvent) => {
    focused.value = withTiming(1, { duration: 200 });
    props.onFocus?.(e);
  };

  const handleBlur = (e: BlurEvent) => {
    focused.value = withTiming(0, { duration: 200 });
    props.onBlur?.(e);
  };

  useImperativeHandle(
    ref,
    () => ({
      focus: () => {
        textInputRef.current?.focus();
      },
      flashError: () => {
        error.value = withSequence(
          withTiming(1, { duration: 200 }),
          withDelay(100, withTiming(0, { duration: 200 }))
        );

        shake.value = withSequence(
          withTiming(8, { duration: 50 }),
          withTiming(-8, { duration: 50 }),
          withTiming(8, { duration: 50 }),
          withTiming(-8, { duration: 50 }),
          withTiming(8, { duration: 50 }),
          withTiming(0, { duration: 50 })
        );
      },
    }),
    [error, shake]
  );

  const idleLabel = color("textSecondary", 0.6);
  const activeLabel = color("textSecondary");
  const dangerColor = color("danger");
  // Filled field: the border matches the fill at rest and turns accent on focus.
  const idleBorder = color("fill");
  const activeBorder = color("accent");

  const animatedStyles = {
    label: useAnimatedStyle(() => {
      const initialColor = interpolateColor(
        focused.value,
        [0, 1],
        [idleLabel, activeLabel]
      );
      const resolved = interpolateColor(
        error.value,
        [0, 1],
        [initialColor, dangerColor]
      );

      return { color: resolved };
    }),
    card: useAnimatedStyle(() => {
      const initialBorderColor = interpolateColor(
        focused.value,
        [0, 1],
        [idleBorder, activeBorder]
      );
      const borderColor = interpolateColor(
        error.value,
        [0, 1],
        [initialBorderColor, dangerColor]
      );

      return { borderColor, transform: [{ translateX: shake.value }] };
    }),
  };

  useEffect(() => {
    const subscription = Keyboard.addListener("keyboardDidHide", () => {
      textInputRef.current?.blur();
    });

    return () => {
      subscription.remove();
    };
  }, []);

  return (
    <Button
      variant="base"
      size="base"
      onPress={() => textInputRef.current?.focus()}
      style={[styles.container, containerStyle]}
    >
      <AnimatedCard tone="fill" style={[styles.card, animatedStyles.card, cardStyle]}>
        {label && (
          <AnimatedText variant="caption" style={animatedStyles.label}>
            {label}
          </AnimatedText>
        )}
        <View
          style={{ flexDirection: "row", alignItems: "center" }}
          pointerEvents={pointerEvents}
        >
          <RNTextInput
            ref={textInputRef}
            onFocus={handleFocus}
            onBlur={handleBlur}
            placeholderTextColor={color("textSecondary", 0.6)}
            cursorColor={color("text")}
            selectionColor={Platform.select({
              ios: color("text"),
              android: color("text", 0.2),
            })}
            selectionHandleColor={color("text")}
            style={[styles.textInput, { color: color("text") }, style, { flex: 1 }]}
            {...props}
          />
          {suffix && <Text style={[styles.textInput, style, { color: color("textSecondary") }]}>{suffix}</Text>}
        </View>
      </AnimatedCard>
    </Button>
  );
}

const styles = StyleSheet.create({
  container: {
    alignSelf: "stretch",
    flexDirection: "column",
  },
  card: {
    width: "100%",
    // Two fields side by side end up the same height.
    flexGrow: 1,
    borderWidth: 1.5,
    borderRadius: radius.md,
    minHeight: minTouch,
    paddingVertical: space.md,
    paddingHorizontal: space.lg,
    gap: space.xs,
    justifyContent: "center",
  },
  textInput: {
    padding: 0,
    includeFontPadding: false,
    fontSize: typeScale.body.fontSize,
    fontFamily: fontFamilyFor("text", 400),
  },
});

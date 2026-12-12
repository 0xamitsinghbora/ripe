import getColor from "@/lib/ui/getColor";
import React, { RefObject, useEffect, useRef, useState } from "react";
import {
  BlurEvent,
  FocusEvent,
  Keyboard,
  TextInput as RNTextInput,
  StyleSheet,
  TextInputProps,
} from "react-native";
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import useThemedStyles from "@/lib/ui/useThemedStyles";
import useLegacyColor from "@/lib/ui/useLegacyColor";
import { minTouch, radius, space, typeScale } from "@/lib/ui/tokens";
import { fontFamilyFor } from "@/lib/ui/fonts";

const AnimatedTextInput = Animated.createAnimatedComponent(RNTextInput);

export type TextInputHandle = {
  focus: () => void;
  flashError: () => void;
};

export default function TextInput({
  style,
  onFocus,
  onBlur,
  ref,
  ...props
}: TextInputProps & { ref?: React.Ref<TextInputHandle> }) {
  const getColor = useLegacyColor();
  const styles = useThemedStyles(makeStyles);
  const [isFocused, setIsFocused] = useState(false);
  const internalRef = useRef<RNTextInput>(null);

  const error = useSharedValue(0);
  const shake = useSharedValue(0);

  const handleFocus = (e: FocusEvent) => {
    setIsFocused(true);
    onFocus?.(e);
  };

  const handleBlur = (e: BlurEvent) => {
    setIsFocused(false);
    onBlur?.(e);
  };

  useEffect(() => {
    const subscription = Keyboard.addListener("keyboardDidHide", () => {
      internalRef.current?.blur();
    });
    return () => { subscription.remove(); };
  }, []);

  const setInputRef = (instance: RNTextInput | null) => {
    internalRef.current = instance;

    if (ref) {
      const handle: TextInputHandle = {
        focus: () => {
          internalRef.current?.focus();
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
      };

      if (typeof ref === "function") {
        ref(handle);
      } else {
        (ref as RefObject<TextInputHandle>).current = handle;
      }
    }
  };

  const primaryColor = getColor("accent");
  // At rest the field is a filled surface with no outline; the border only
  // shows focus and errors.
  const defaultColor = getColor("surface");
  const errorColor = getColor("danger");

  const animatedStyle = useAnimatedStyle(() => {
    "worklet";
    const baseColor = isFocused ? primaryColor : defaultColor;
    const borderColor = interpolateColor(
      error.value,
      [0, 1],
      [baseColor, errorColor]
    );

    return { borderColor, transform: [{ translateX: shake.value }] };
  }, [isFocused, primaryColor, defaultColor, errorColor]);

  return (
    <AnimatedTextInput
      ref={setInputRef}
      style={[styles.textInput, style, animatedStyle]}
      onFocus={handleFocus}
      onBlur={handleBlur}
      placeholderTextColor={getColor("textSecondary")}
      keyboardAppearance="light"
      {...props}
    />
  );
}

const makeStyles = () =>
  StyleSheet.create({
  textInput: {
    borderWidth: 1.5,
    borderColor: getColor("surface"),
    color: getColor("text"),
    borderRadius: radius.md,
    minHeight: minTouch,
    paddingVertical: space.md,
    paddingHorizontal: space.lg,
    fontSize: typeScale.body.fontSize,
    fontFamily: fontFamilyFor("text", 400),
    backgroundColor: getColor("surface"),
  },
});

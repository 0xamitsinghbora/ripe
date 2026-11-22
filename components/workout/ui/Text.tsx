import getColor from "@/lib/workout/getColor";
import resolveFontFamily from "@/lib/ui/resolveFontFamily";
import React from "react";
import {
  Platform,
  Text as RNText,
  StyleSheet,
  TextProps,
  TextStyle,
} from "react-native";

/**
 * Text primitive for the workout screens. Unlike the app-wide `ui/Text`, weight
 * and size are read off `style` (that is how every ported workout screen calls
 * it), but font resolution goes through the shared Flow Inter mapping so it
 * matches the fonts actually loaded at startup.
 */
export default function Text({ style, ...props }: TextProps) {
  // Wrapping in an array matters: `flatten` returns undefined for a nullish
  // argument, but always returns an object for an array.
  const flat = StyleSheet.flatten<TextStyle>([style]);
  const { fontWeight, fontStyle, ...rest } = flat;
  const fontFamily = resolveFontFamily({
    weight: fontWeight,
    style: fontStyle,
  });

  return (
    <RNText
      {...props}
      style={[
        {
          fontFamily,
          color: getColor("foreground"),
          ...(Platform.OS === "android" ? { includeFontPadding: false } : null),
        },
        rest,
      ]}
    />
  );
}

import resolveFontFamily from "@/lib/ui/resolveFontFamily";
import React from "react";
import {
  Platform,
  Text as RNText,
  StyleSheet,
  TextProps,
  TextStyle,
} from "react-native";
import useLegacyColor from "@/lib/ui/useLegacyColor";

/**
 * Text primitive for the workout screens. Unlike the app-wide `ui/Text`, weight
 * and size are read off `style` (that is how every ported workout screen calls
 * it), but font resolution goes through the shared resolver (system font, with
 * explicit families only for RTL scripts).
 */
export default function Text({ style, ...props }: TextProps) {
  const getColor = useLegacyColor();
  // Wrapping in an array matters: `flatten` returns undefined for a nullish
  // argument, but always returns an object for an array.
  const flat = StyleSheet.flatten<TextStyle>([style]);
  const fontFamily = resolveFontFamily({
    weight: flat.fontWeight,
    style: flat.fontStyle,
  });
  // System font takes fontWeight natively; an explicit (RTL) family encodes it.
  const { fontWeight, ...withoutWeight } = flat;
  const rest = fontFamily ? withoutWeight : { ...withoutWeight, fontWeight };

  return (
    <RNText
      {...props}
      style={[
        {
          ...(fontFamily ? { fontFamily } : null),
          color: getColor("foreground"),
          ...(Platform.OS === "android" ? { includeFontPadding: false } : null),
        },
        rest,
      ]}
    />
  );
}

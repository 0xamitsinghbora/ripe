import useColors from "@/lib/ui/useColors";
import resolveFontFamily from "@/lib/ui/resolveFontFamily";
import React from "react";
import {
  I18nManager,
  Platform,
  Text as RNText,
  TextProps as RNTextProps,
  StyleSheet,
  TextStyle,
} from "react-native";

function TextWrapper(props: RNTextProps) {
  const isRTL = I18nManager.isRTL;
  const flat = StyleSheet.flatten<TextStyle>(props.style);
  const fontFamily = resolveFontFamily({
    weight: flat.fontWeight,
    style: flat.fontStyle,
    isRTL,
  });

  // An explicit RTL family encodes its own weight; the system font takes
  // `fontWeight` natively, so only strip it when a family was chosen.
  const { fontWeight, ...withoutWeight } = flat;
  const rest = fontFamily ? withoutWeight : { ...withoutWeight, fontWeight };

  return (
    <RNText
      {...props}
      style={[
        {
          ...(fontFamily ? { fontFamily } : null),
          writingDirection: isRTL ? "rtl" : "ltr",
          ...(Platform.OS === "android" && !isRTL
            ? { includeFontPadding: false }
            : null),
        },
        rest,
      ]}
    />
  );
}

export type FontSize =
  | "10"
  | "12"
  | "14"
  | "16"
  | "18"
  | "20"
  | "24"
  | "28"
  | "32"
  | "40"
  | "48";

export type FontWeight =
  | "100"
  | "200"
  | "300"
  | "400"
  | "500"
  | "600"
  | "700"
  | "800"
  | "900";

export type TextProps = {
  children: React.ReactNode;
  size?: FontSize;
  weight?: FontWeight;
  color?: string;
} & RNTextProps;

export default function Text({
  size = "18",
  weight = "400",
  color,
  ...rest
}: TextProps) {
  const { color: themeColor } = useColors();
  const resolvedColor = color ?? themeColor("foreground");
  const fontSize = Number(size);
  return (
    <TextWrapper
      {...rest}
      style={[{ fontSize, fontWeight: weight, color: resolvedColor }, rest.style]}
    />
  );
}

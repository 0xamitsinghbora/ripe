import useColors from "@/lib/ui/useColors";
import type { ColorName } from "@/lib/ui/getColor";
import { typeScale, type TypeVariant } from "@/lib/ui/tokens";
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
  /**
   * Named text style from the type scale (lib/ui/tokens). Prefer this over
   * `size`/`weight` — those are legacy escape hatches.
   */
  variant?: TypeVariant;
  /** Color token. Ignored when `color` is given. Defaults to `text`. */
  tone?: ColorName;
  /** Tabular figures — use for any number that can change. */
  numeric?: boolean;
  size?: FontSize;
  weight?: FontWeight;
  color?: string;
} & RNTextProps;

export default function Text({
  variant,
  tone,
  numeric,
  size,
  weight,
  color,
  ...rest
}: TextProps) {
  const { color: themeColor } = useColors();
  const resolvedColor = color ?? themeColor(tone ?? "text");
  const v = variant ? typeScale[variant] : undefined;
  const fontSize = size ? Number(size) : (v?.fontSize ?? 18);
  const fontWeight = weight ?? v?.fontWeight ?? "400";
  // Variant line height only applies when the size wasn't overridden.
  const lineHeight = v && !size ? v.lineHeight : undefined;
  return (
    <TextWrapper
      {...rest}
      style={[
        {
          fontSize,
          fontWeight,
          color: resolvedColor,
          ...(lineHeight ? { lineHeight } : null),
          ...(v?.letterSpacing && !size ? { letterSpacing: v.letterSpacing } : null),
          ...(numeric ? { fontVariant: ["tabular-nums" as const] } : null),
        },
        rest.style,
      ]}
    />
  );
}

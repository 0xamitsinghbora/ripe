import useColors from "@/lib/ui/useColors";
import type { ColorName } from "@/lib/ui/getColor";
import { typeScale, type TypeVariant } from "@/lib/ui/tokens";
import resolveFontFamily from "@/lib/ui/resolveFontFamily";
import type { FontRole } from "@/lib/ui/fonts";
import React from "react";
import {
  I18nManager,
  Text as RNText,
  TextProps as RNTextProps,
  StyleSheet,
  TextStyle,
} from "react-native";

function TextWrapper({ fontRole, ...props }: RNTextProps & { fontRole: FontRole }) {
  const isRTL = I18nManager.isRTL;
  const flat = StyleSheet.flatten<TextStyle>(props.style);
  const fontFamily = flat.fontFamily
    ? undefined
    : resolveFontFamily({
        weight: flat.fontWeight,
        style: flat.fontStyle,
        isRTL,
        role: fontRole,
      });

  // A resolved family encodes its own weight (Android would otherwise fake a
  // bold on top of it), so strip `fontWeight` when a family was chosen.
  const { fontWeight, ...withoutWeight } = flat;
  const rest = fontFamily ? withoutWeight : { ...withoutWeight, fontWeight };

  return (
    <RNText
      {...props}
      style={[
        {
          ...(fontFamily ? { fontFamily } : null),
          writingDirection: isRTL ? "rtl" : "ltr",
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

const SIZE_TO_VARIANT: Record<FontSize, TypeVariant> = {
  "10": "caption",
  "12": "caption",
  "14": "subhead",
  "16": "body",
  "18": "headline",
  "20": "headline",
  "24": "title2",
  "28": "title1",
  "32": "title1",
  "40": "display",
  "48": "display",
};

function sizeToVariant(size: FontSize): TypeVariant {
  return SIZE_TO_VARIANT[size];
}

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
  /** Legacy: prefer `variant`. Snaps to the nearest type-scale step. */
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
  // A legacy `size` snaps to the nearest step of the type scale, so the app
  // only ever renders the seven text styles. It keeps its old default weight.
  const v = typeScale[variant ?? (size ? sizeToVariant(size) : "body")];
  const fontSize = v.fontSize;
  const fontWeight = weight ?? (variant || !size ? v.fontWeight : "400");
  const lineHeight = v.lineHeight;
  const role: FontRole =
    v === typeScale.display || v === typeScale.title1 || v === typeScale.title2
      ? "display"
      : "text";
  return (
    <TextWrapper
      {...rest}
      fontRole={role}
      style={[
        {
          fontSize,
          fontWeight,
          color: resolvedColor,
          lineHeight,
          ...(v.letterSpacing ? { letterSpacing: v.letterSpacing } : null),
          ...(numeric ? { fontVariant: ["tabular-nums" as const] } : null),
        },
        rest.style,
      ]}
    />
  );
}

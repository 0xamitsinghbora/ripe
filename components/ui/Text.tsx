import useColors from "@/lib/ui/useColors";
import type { ColorName } from "@/lib/ui/getColor";
import { typeScale, type TypeVariant } from "@/lib/ui/tokens";
import resolveFontFamily from "@/lib/ui/resolveFontFamily";
import type { FontRole } from "@/lib/ui/fonts";
import { TintInkContext } from "./TintInkContext";
import React, { useContext } from "react";
import {
  PixelRatio,
  Text as RNText,
  TextProps as RNTextProps,
  StyleSheet,
  TextStyle,
} from "react-native";

function TextWrapper({ fontRole, ...props }: RNTextProps & { fontRole: FontRole }) {
  const flat = StyleSheet.flatten<TextStyle>(props.style);
  const fontFamily = flat.fontFamily
    ? undefined
    : resolveFontFamily({
        weight: flat.fontWeight,
        style: flat.fontStyle,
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
          writingDirection: "ltr",
        },
        rest,
      ]}
    />
  );
}

const HERO_MAX_SCALE = 1.5;

type FontWeight =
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
  /** Named text style from the type scale (lib/ui/tokens). */
  variant?: TypeVariant;
  /** Color token. Ignored when `color` is given. Defaults to `text`, or the ink of a tinted `Surface`. */
  tone?: ColorName;
  /** Tabular figures — use for any number that can change. */
  numeric?: boolean;
  weight?: FontWeight;
  color?: string;
} & RNTextProps;

export default function Text({
  variant,
  tone,
  numeric,
  weight,
  color,
  ...rest
}: TextProps) {
  const { color: themeColor } = useColors();
  const tintInk = useContext(TintInkContext);
  const resolvedColor = color ?? (tone ? themeColor(tone) : (tintInk ?? themeColor("text")));
  const v = typeScale[variant ?? "body"];
  const fontSize = v.fontSize;
  const fontWeight = weight ?? v.fontWeight;
  // Android scales large sizes less than small ones, so a scaled line can be lower than its letters: let the font decide.
  const lineHeight = PixelRatio.getFontScale() >= 1.3 ? undefined : v.lineHeight;
  // One family for every role now; the role is kept for resolveFontFamily's signature.
  // The big numbers are large already: they grow less than the text around them.
  const isBig = v === typeScale.hero || v === typeScale.display;
  const role: FontRole = v === typeScale.display || v === typeScale.title1 ? "display" : "text";
  return (
    <TextWrapper
      maxFontSizeMultiplier={isBig ? HERO_MAX_SCALE : undefined}
      {...rest}
      fontRole={role}
      style={[
        {
          fontSize,
          fontWeight,
          color: resolvedColor,
          lineHeight,
          ...(v.letterSpacing ? { letterSpacing: v.letterSpacing } : null),
          ...(v === typeScale.overline ? { textTransform: "uppercase" as const } : null),
          ...(numeric ? { fontVariant: ["tabular-nums" as const] } : null),
        },
        rest.style,
      ]}
    />
  );
}

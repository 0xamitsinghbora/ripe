import React from "react";
import { StyleSheet, View, type TextStyle } from "react-native";
import type { ColorName } from "@/lib/ui/getColor";
import { fontFamilyFor } from "@/lib/ui/fonts";
import { continuousCurve, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import Text, { TextProps } from "./Text";

export type TitleProps = TextProps & {
  /** Use the editorial Instrument Serif display face at any variant size (default on for `display` and `title1`). */
  serif?: boolean;
  /** Italicize editorial serif titles (`InstrumentSerif_400Regular_Italic`). */
  italic?: boolean;
  /** Wrap the entire title in a color-highlighted pill (`true` uses `highlightTone`, or pass a `ColorName`). */
  pill?: boolean | ColorName;
  /** Substring inside a string `children` to render in an inline color-highlighted pill. */
  highlight?: string;
  /** Color token for `pill` or `highlight` (defaults to `"accent"`). */
  highlightTone?: ColorName;
  /** Visual fill style for highlighted pills: `"solid"` (vibrant fill) or `"soft"` (tinted badge). */
  pillVariant?: "solid" | "soft";
};

function resolvePillColors(
  tone: ColorName,
  variant: "solid" | "soft",
  scheme: "light" | "dark",
  color: (name: ColorName, opacity?: number) => string,
) {
  if (variant === "soft") {
    return {
      bg: color(tone, scheme === "dark" ? 0.18 : 0.14),
      fg: color(tone),
    };
  }
  if (tone === "bg" || tone === "surface" || tone === "surfaceRaised" || tone === "fill") {
    return { bg: color(tone), fg: color("text") };
  }
  const fg =
    tone === "accent"
      ? color("onAccent")
      : tone === "sleep"
        ? color("white")
        : scheme === "dark"
          ? color("onAccent")
          : color("onColor");
  return { bg: color(tone), fg };
}

export default function Title({
  variant = "title1",
  serif,
  italic = false,
  pill,
  highlight,
  highlightTone = "accent",
  pillVariant = "solid",
  weight,
  style,
  children,
  ...rest
}: TitleProps) {
  const { color, scheme } = useColors();
  const isDisplayVariant = variant === "display" || variant === "title1";
  const isSerif = serif ?? isDisplayVariant;
  const resolvedWeight = isSerif ? "400" : (weight ?? "600");
  const needsExplicitFamily =
    (serif !== undefined && serif !== isDisplayVariant) || (isSerif && italic);
  const flatStyle = style ? StyleSheet.flatten<TextStyle>(style) : undefined;
  const resolvedStyle = [
    needsExplicitFamily
      ? {
          fontFamily: fontFamilyFor(
            isSerif ? "display" : "text",
            isSerif ? 400 : Number(resolvedWeight),
            italic ? "italic" : undefined,
          ),
        }
      : italic
        ? { fontStyle: "italic" as const }
        : null,
    style,
  ];

  const activeTone: ColorName = typeof pill === "string" ? pill : highlightTone;
  const pillPalette = resolvePillColors(activeTone, pillVariant, scheme, color);

  if (pill) {
    return (
      <View
        style={[
          styles.pillContainer,
          continuousCurve,
          { backgroundColor: pillPalette.bg },
        ]}
      >
        <Text
          weight={resolvedWeight}
          color={pillPalette.fg}
          {...rest}
          variant={variant}
          style={resolvedStyle}
        >
          {children}
        </Text>
      </View>
    );
  }

  if (highlight && typeof children === "string") {
    const idx = children.toLowerCase().indexOf(highlight.toLowerCase());
    if (idx !== -1) {
      const before = children.slice(0, idx);
      const match = children.slice(idx, idx + highlight.length);
      const after = children.slice(idx + highlight.length);
      const isCentered = flatStyle?.textAlign === "center";
      const renderWords = (segment: string, keyPrefix: string) =>
        segment.split(/(\s+)/).map((part, i) =>
          part.length === 0 ? null : (
            <Text
              key={`${keyPrefix}-${i}`}
              weight={resolvedWeight}
              {...rest}
              variant={variant}
              style={resolvedStyle}
            >
              {part}
            </Text>
          ),
        );

      return (
        <View
          accessible
          accessibilityRole="header"
          accessibilityLabel={children}
          style={[styles.inlineRow, isCentered ? styles.inlineCentered : null]}
        >
          {before ? renderWords(before, "pre") : null}
          <View
            style={[
              styles.inlinePill,
              continuousCurve,
              { backgroundColor: pillPalette.bg },
            ]}
          >
            <Text
              weight={resolvedWeight}
              color={pillPalette.fg}
              {...rest}
              variant={variant}
              style={resolvedStyle}
            >
              {match}
            </Text>
          </View>
          {after ? renderWords(after, "post") : null}
        </View>
      );
    }
  }

  return (
    <Text
      weight={resolvedWeight}
      {...rest}
      variant={variant}
      style={resolvedStyle}
    >
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  pillContainer: {
    alignSelf: "flex-start",
    borderRadius: radius.full,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
  },
  inlineRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
  },
  inlineCentered: {
    justifyContent: "center",
  },
  inlinePill: {
    borderRadius: radius.full,
    paddingHorizontal: space.sm,
    paddingVertical: 2,
  },
});

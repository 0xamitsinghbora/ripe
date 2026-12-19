import React from "react";
import { StyleSheet, View, type TextStyle } from "react-native";
import type { ColorName } from "@/lib/ui/getColor";
import { continuousCurve, radius, space, type FamilyKey } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { familyFor } from "@/lib/ui/theme";
import Text, { TextProps } from "./Text";

export type TitleProps = TextProps & {
  /** `screen` = title1 (30/36); `question` = 28/34, for onboarding and full-screen questions. */
  size?: "screen" | "question";
  /** No longer has an effect: titles are Plus Jakarta Sans 800. Kept so callers compile. */
  serif?: boolean;
  /** No longer has an effect: no italic in the redesign. Kept so callers compile. */
  italic?: boolean;
  /** Wrap the whole title in a pill (a family's tint and ink). */
  pill?: boolean | ColorName;
  /** Substring of a string `children` to set in an inline pill. */
  highlight?: string;
  /** Picks the pill's family from an older colour name (see `familyOfTone`). */
  highlightTone?: ColorName;
  /** The pill's family; wins over `highlightTone`. Default carbs. */
  family?: FamilyKey;
  /** No longer has an effect: pills are always the soft family look. Kept so callers compile. */
  pillVariant?: "solid" | "soft";
};

/** The family that stands for an older colour token. */
function familyOfTone(tone: ColorName | undefined): FamilyKey {
  switch (tone) {
    case "protein":
      return "protein";
    case "fat":
    case "recovery":
      return "fat";
    case "info":
    case "sleep":
      return "water";
    case "workout":
      return "train";
    case "diet":
    case "success":
      return "fiber";
    default:
      return "carbs";
  }
}

export default function Title({
  variant = "title1",
  size,
  serif: _serif,
  italic: _italic,
  pill,
  highlight,
  highlightTone,
  family,
  pillVariant: _pillVariant,
  weight = "800",
  style,
  children,
  ...rest
}: TitleProps) {
  const { scheme } = useColors();
  const resolvedVariant = size === "question" ? "question" : size === "screen" ? "title1" : variant;
  const resolvedStyle = style;
  const flatStyle = style ? StyleSheet.flatten<TextStyle>(style) : undefined;
  const pillFamily = familyFor(scheme, family ?? familyOfTone(typeof pill === "string" ? pill : highlightTone));

  if (pill) {
    return (
      <View style={[styles.pillContainer, continuousCurve, { backgroundColor: pillFamily.tint }]}>
        <Text weight={weight} color={pillFamily.ink} {...rest} variant={resolvedVariant} style={resolvedStyle}>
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
            <Text key={`${keyPrefix}-${i}`} weight={weight} {...rest} variant={resolvedVariant} style={resolvedStyle}>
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
          <View style={[styles.inlinePill, continuousCurve, { backgroundColor: pillFamily.tint }]}>
            <Text weight={weight} color={pillFamily.ink} {...rest} variant={resolvedVariant} style={resolvedStyle}>
              {match}
            </Text>
          </View>
          {after ? renderWords(after, "post") : null}
        </View>
      );
    }
  }

  return (
    <Text weight={weight} {...rest} variant={resolvedVariant} style={resolvedStyle}>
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

import { PeekCarousel } from "@/components/ui/Carousel";
import PressableScale from "@/components/ui/PressableScale";
import Text from "@/components/ui/Text";
import Title from "@/components/ui/Title";
import assessBody, { getLookBand, getLookOptions, type BodyFacts, type LookKey } from "@/lib/body/assessBody";
import { getAvatar } from "@/lib/body/avatars";
import { haptic } from "@/lib/ui/haptics";
import { continuousCurve, radius, shadows, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { clamp } from "@/shared/math";
import { useState } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import FilledImage from "./FilledImage";

type Props = {
  data: BodyFacts;
  selected?: LookKey;
  onSelect: (key: LookKey) => void;
};

/**
 * Pictures to point at: which body is closest to yours? Named by plain visual
 * landmarks (abs, flat stomach, soft waist, round belly) without ambiguous
 * "small belly / big belly" comparisons.
 */
const LOOK_COPY: Record<"male" | "female", Record<LookKey, { name: string; hint: string }>> = {
  male: {
    ultra_lean: { name: "Abs show", hint: "Visible abs, very little fat" },
    lean: { name: "Abs show", hint: "Visible abs, very little fat" },
    fit: { name: "Flat stomach", hint: "Flat waist, no visible abs" },
    average: { name: "Soft waist", hint: "Some softness around the middle" },
    obese: { name: "Round belly", hint: "Full midsection, chest and arms" },
    severely_obese: { name: "Round belly", hint: "Full midsection, chest and arms" },
  },
  female: {
    ultra_lean: { name: "Very thin", hint: "Thin arms and legs, flat stomach" },
    lean: { name: "Slim", hint: "Flat stomach, slim thighs" },
    fit: { name: "Slim", hint: "Flat stomach, slim thighs" },
    average: { name: "Soft waist", hint: "Soft waist, gentle lower-belly curve" },
    obese: { name: "Round belly", hint: "Full arms, belly and thighs" },
    severely_obese: { name: "Round belly", hint: "Full arms, belly and thighs" },
  },
};

const DOT_SPACE = space.sm + space.sm;

export default function LookGrid({ data, selected, onSelect }: Props) {
  const { color, scheme } = useColors();
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const sex = data.sex ?? "male";
  // Without the picture itself, so the bodies don't change under the finger.
  const { bodyFat, muscle } = assessBody({ ...data, look: undefined });
  const looks = getLookOptions(data, selected);

  const [areaHeight, setAreaHeight] = useState(0);
  const cardWidth = Math.round(clamp(screenWidth - 96, 232, 304));
  const captionSpace = 116;
  const dotsSpace = looks.length > 1 ? DOT_SPACE : 0;
  const maxImageHeight =
    areaHeight > 0
      ? Math.max(200, areaHeight - captionSpace - dotsSpace - space.sm)
      : Number.POSITIVE_INFINITY;
  const imageHeight = Math.min(Math.round(clamp(screenHeight * 0.4, 230, 300)), maxImageHeight);

  // Start centered on the user's pick (when revisiting) or closest estimate,
  // without marking it selected so tapping still confirms their choice.
  const initialIndex = (() => {
    if (selected) {
      const idx = looks.indexOf(selected);
      if (idx >= 0) return idx;
    }
    let bestIdx = 0;
    let bestDist = Number.POSITIVE_INFINITY;
    looks.forEach((key, i) => {
      const [min, max] = getLookBand(sex, key);
      const dist = Math.max(0, min - bodyFat, bodyFat - max);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    });
    return bestIdx;
  })();

  return (
    <View
      style={styles.container}
      onLayout={(e) => {
        const next = Math.floor(e.nativeEvent.layout.height);
        if (next > 0 && next !== areaHeight) setAreaHeight(next);
      }}
    >
      <PeekCarousel
        items={looks}
        keyExtractor={(key) => key}
        itemWidth={cardWidth}
        initialIndex={initialIndex}
        dotLabel={(key) => LOOK_COPY[sex][key].name}
        accessibilityRole="radiogroup"
        renderItem={({ item: key, isActive, scrollToItem }) => {
          const isSelected = key === selected;
          const copy = LOOK_COPY[sex][key];
          return (
            <PressableScale
              feedback={isActive ? "selection" : "none"}
              onPress={() => {
                if (!isActive) {
                  haptic.selection();
                  scrollToItem();
                  return;
                }
                onSelect(key);
              }}
              accessibilityRole="radio"
              accessibilityState={{ checked: isSelected }}
              accessibilityLabel={`${copy.name}. ${copy.hint}`}
              style={[
                styles.card,
                {
                  backgroundColor: isSelected ? color("surfaceRaised") : color("surface"),
                  boxShadow: scheme === "dark" ? undefined : shadows.card,
                  borderColor: scheme === "dark" ? color("border") : undefined,
                  borderWidth: scheme === "dark" ? 1 : 0,
                },
              ]}
            >
              <FilledImage
                source={getAvatar(sex, key, muscle).source}
                style={[styles.image, { height: imageHeight }]}
              />
              <View style={styles.caption}>
                <Title variant="title1" serif style={styles.centered}>
                  {copy.name}
                </Title>
                <Text variant="caption" tone="textSecondary" style={styles.centered}>
                  {copy.hint}
                </Text>
                <Text
                  variant="caption"
                  weight="600"
                  tone="accent"
                  style={[styles.centered, styles.action, !isActive && styles.hiddenAction]}
                >
                  {isSelected ? "Selected" : "Choose →"}
                </Text>
              </View>
              {isSelected && (
                <View
                  pointerEvents="none"
                  style={[styles.selectedRing, { borderColor: color("accent") }]}
                />
              )}
            </PressableScale>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "center",
  },
  card: {
    width: "100%",
    borderRadius: radius.lg,
    ...continuousCurve,
    overflow: "hidden",
  },
  image: {
    width: "100%",
  },
  caption: {
    paddingVertical: space.md,
    paddingHorizontal: space.md,
    gap: space.xs,
  },
  centered: {
    textAlign: "center",
  },
  action: {
    marginTop: space.xs,
  },
  hiddenAction: {
    opacity: 0,
  },
  selectedRing: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: radius.lg,
    ...continuousCurve,
    borderWidth: 2,
  },
});

import { ScrollView, StyleSheet, View } from "react-native";

import PressableScale from "../ui/PressableScale";
import Surface from "../ui/Surface";
import Text from "../ui/Text";
import type { MealAlternative } from "@/lib/db/types";
import { minTouch, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";
import { useTranslation } from "@/lib/i18n";

type Props = {
  alternatives?: MealAlternative[];
  onSelect: (label: string) => void;
  disabled?: boolean;
};

function titleCase(text: string): string {
  return text
    .split(" ")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

/**
 * One-tap corrections for a photo-recognized meal.
 *
 * Recognition testing showed the correct food is almost always inside the top
 * four even when it isn't first, so surfacing the runner-ups converts a wrong
 * result into a single tap instead of a typed correction.
 */
export default function MealAlternatives({
  alternatives,
  onSelect,
  disabled = false,
}: Props) {
  const { t } = useTranslation();
  const { color } = useColors();
  if (!alternatives || alternatives.length === 0) return null;

  return (
    <View style={styles.container}>
      <Text variant="subhead" color={color("textSecondary")}>
        {t("meal.notQuite")}
      </Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
      >
        {alternatives.map((alternative) => (
          <PressableScale
            key={`alternative-${alternative.label}`}
            feedback="selection"
            accessibilityRole="button"
            disabled={disabled}
            onPress={() => {
              onSelect(alternative.label);
            }}
          >
            <Surface style={[styles.chip, disabled && styles.chipDisabled]}>
              <Text variant="subhead">
                {titleCase(alternative.label)}
              </Text>
            </Surface>
          </PressableScale>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: space.sm,
    paddingBottom: space.xl,
  },
  row: {
    flexDirection: "row",
    gap: space.sm,
    paddingRight: space.lg,
  },
  chip: {
    minHeight: minTouch,
    borderRadius: radius.full,
    justifyContent: "center",
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  chipDisabled: {
    opacity: 0.5,
  },
});

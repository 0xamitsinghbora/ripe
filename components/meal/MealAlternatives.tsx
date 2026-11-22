import { ScrollView, StyleSheet, View } from "react-native";

import Button from "../ui/Button";
import Surface from "../ui/Surface";
import Text from "../ui/Text";
import type { MealAlternative } from "@/lib/db/types";
import useLegacyColor from "@/lib/ui/useLegacyColor";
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
  const getColor = useLegacyColor();
  if (!alternatives || alternatives.length === 0) return null;

  return (
    <View style={styles.container}>
      <Text size="14" color={getColor("mutedForeground")}>
        {t("meal.notQuite")}
      </Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
      >
        {alternatives.map((alternative) => (
          <Button
            key={`alternative-${alternative.label}`}
            variant="base"
            size="base"
            disabled={disabled}
            onPress={() => {
              onSelect(alternative.label);
            }}
          >
            <Surface style={[styles.chip, disabled && styles.chipDisabled]}>
              <Text size="14" weight="500">
                {titleCase(alternative.label)}
              </Text>
            </Surface>
          </Button>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 8,
    paddingBottom: 24,
  },
  row: {
    flexDirection: "row",
    gap: 8,
    paddingRight: 16,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  chipDisabled: {
    opacity: 0.5,
  },
});

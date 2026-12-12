import { StyleSheet, View } from "react-native";
import { DropletIcon } from "lucide-react-native";
import PressableScale from "../ui/PressableScale";
import Text from "../ui/Text";
import { setMealItemOil } from "@/lib/db/repositories/mealRepository";
import { OIL_LEVELS, type OilLevel } from "@/lib/food/oilLevel";
import { useTranslation } from "@/lib/i18n";
import { haptic } from "@/lib/ui/haptics";
import { minTouch, radius, space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

type Props = {
  itemId: string;
  level: OilLevel;
};

/**
 * One-tap oil / ghee level for an oil-heavy dish (ISS-040): Light · Medium ·
 * Heavy. Medium is the food table's own recipe. Shown on the meal card and
 * the food's own screen.
 */
export default function OilPill({ itemId, level }: Props) {
  const { t } = useTranslation();
  const { color } = useColors();

  return (
    <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel={t("meal.oil.label")}>
      <DropletIcon size={14} color={color("textSecondary")} />
      {OIL_LEVELS.map((option) => {
        const selected = option === level;
        return (
          <PressableScale
            key={option}
            scaleTo={0.94}
            hitSlop={(minTouch - 32) / 2}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            accessibilityLabel={`${t("meal.oil.label")}: ${t(`meal.oil.${option}`)}`}
            onPress={() => {
              if (selected) return;
              haptic.selection();
              setMealItemOil(itemId, option);
            }}
            style={[styles.chip, { backgroundColor: selected ? color("text") : color("fill") }]}
          >
            <Text variant="caption" color={selected ? color("bg") : color("text")} style={selected ? styles.bold : null}>
              {t(`meal.oil.${option}`)}
            </Text>
          </PressableScale>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
  },
  chip: {
    minHeight: 32,
    paddingHorizontal: space.md,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  bold: {
    fontWeight: "700",
  },
});

import { StyleSheet, View } from "react-native";
import Chip from "../ui/Chip";
import { setMealItemOil } from "@/lib/db/repositories/mealRepository";
import { OIL_LEVELS, type OilLevel } from "@/lib/food/oilLevel";
import { space } from "@/lib/ui/tokens";

const OIL_LABELS: Record<OilLevel, string> = {
  light: "Light",
  medium: "Medium",
  heavy: "Heavy",
};

type Props = {
  itemId: string;
  level: OilLevel;
};

/**
 * One-tap oil / ghee level for an oil-heavy dish: Light · Medium ·
 * Heavy. Medium is the food table's own recipe.
 */
export default function OilPill({ itemId, level }: Props) {
  return (
    <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel="Oil / ghee">
      {OIL_LEVELS.map((option) => {
        const selected = option === level;
        const label = OIL_LABELS[option];
        return (
          <Chip
            key={option}
            label={label}
            selected={selected}
            accessibilityRole="radio"
            accessibilityLabel={`Oil / ghee: ${label}`}
            onPress={() => {
              if (!selected) setMealItemOil(itemId, option);
            }}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
});

import { StyleSheet, View } from "react-native";
import { DropletIcon } from "lucide-react-native";
import Chip from "../ui/Chip";
import { setMealItemOil } from "@/lib/db/repositories/mealRepository";
import { OIL_LEVELS, type OilLevel } from "@/lib/food/oilLevel";
import { space } from "@/lib/ui/tokens";
import useColors from "@/lib/ui/useColors";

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
 * Heavy. Medium is the food table's own recipe. Shown on the meal card and
 * the food's own screen.
 */
export default function OilPill({ itemId, level }: Props) {
  const { color } = useColors();

  return (
    <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel="Oil / ghee">
      <DropletIcon size={14} color={color("textSecondary")} />
      {OIL_LEVELS.map((option) => {
        const selected = option === level;
        const label = OIL_LABELS[option];
        return (
          <Chip
            key={option}
            label={label}
            selected={selected}
            selectedTone="diet"
            compact
            weight={selected ? "700" : "400"}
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
    gap: space.xs,
  },
});

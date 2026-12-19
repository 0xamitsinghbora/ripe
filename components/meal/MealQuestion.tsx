import { StyleSheet, View } from "react-native";
import Chip from "@/components/ui/Chip";
import Surface from "@/components/ui/Surface";
import Text from "@/components/ui/Text";
import { setMealItemOil } from "@/lib/db/repositories/mealRepository";
import { OIL_LEVELS, type OilLevel } from "@/lib/food/oilLevel";
import { space } from "@/lib/ui/tokens";
import { LOW_CONFIDENCE, type MealAlternative } from "@/shared/domain";
import { titleCase } from "@/shared/math";
import type { MealFood } from "./MealFoods";

const OIL_LABELS: Record<OilLevel, string> = { light: "Light", medium: "Medium", heavy: "Heavy" };

type Props = {
  name: string;
  foods: MealFood[];
  alternatives?: MealAlternative[];
  confidence?: number;
  onAlternative: (label: string) => void;
};

/**
 * The one thing worth asking when the photo left a doubt: what it is, or how
 * much oil is in it. Never two questions, and none when the photo was clear.
 */
export default function MealQuestion({ name, foods, alternatives = [], confidence, onAlternative }: Props) {
  const isUnsure = confidence !== undefined && confidence < LOW_CONFIDENCE;
  if (isUnsure && alternatives.length > 0) {
    return (
      <Surface tint="carbs" padding="md" style={styles.card}>
        <Text weight="700">{`Is it ${name}, or one of these?`}</Text>
        <View style={styles.chips}>
          {alternatives.map(({ label }) => (
            <Chip
              key={label}
              label={titleCase(label)}
              accessibilityRole="button"
              onPress={() => {
                onAlternative(label);
              }}
            />
          ))}
        </View>
      </Surface>
    );
  }

  // The food in doubt first; any oily one when the whole plate was hard to read.
  const withOil = foods.filter((food) => food.oil !== undefined);
  const oily = withOil.find((food) => food.review !== undefined) ?? (isUnsure ? withOil[0] : undefined);
  if (!oily) return null;
  return (
    <Surface tint="carbs" padding="md" style={styles.card}>
      <Text weight="700">{`How much oil or ghee in the ${oily.name.toLowerCase()}?`}</Text>
      <View style={styles.chips} accessibilityRole="radiogroup">
        {OIL_LEVELS.map((level) => (
          <Chip
            key={level}
            label={OIL_LABELS[level]}
            selected={level === oily.oil}
            accessibilityRole="radio"
            onPress={() => {
              if (level !== oily.oil) setMealItemOil(oily.id, level);
            }}
          />
        ))}
      </View>
    </Surface>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.md },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
});

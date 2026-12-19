import { useLocalSearchParams } from "expo-router";
import MealNutrients from "@/components/nutrients/MealNutrients";
import { useMealItem } from "@/lib/db/hooks";
import { formatAmount } from "@/lib/food/formatAmount";
import scaleMacrosPer100g from "@/lib/utils/nutrition/scaleMacrosPer100g";
import { scaleNutrients } from "@/shared/nutrition/nutrientShape";

export default function MealItemNutrientsScreen() {
  const { mealItemId } = useLocalSearchParams<{ mealItemId: string }>();
  const item = useMealItem(mealItemId);

  return (
    <MealNutrients
      title={item?.name ?? ""}
      what={item ? formatAmount(item.name, item.grams) : ""}
      calories={item ? scaleMacrosPer100g({ grams: item.grams, macrosPer100g: item.macrosPer100g }).calories : 0}
      nutrients={item ? scaleNutrients(item.nutrientsPer100g, item.grams / 100) : undefined}
    />
  );
}

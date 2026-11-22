import Nutrients from "@/components/nutrients/Nutrients";
import { useMealItem } from "@/lib/db/hooks";
import scaleNutrientsPer100g from "@/lib/utils/nutrition/scaleNutrientsPer100g";
import { useLocalSearchParams } from "expo-router";

export default function MealItemNutrientsScreen() {
  const { mealItemId } = useLocalSearchParams<{
    mealItemId: string;
  }>();
  const mealItem = useMealItem(mealItemId) ?? undefined;
  const nutrients = mealItem
    ? scaleNutrientsPer100g({
        grams: mealItem.grams,
        nutrientsPer100g: mealItem.nutrientsPer100g,
      })
    : undefined;
  const name = mealItem?.name.en ?? "";

  return <Nutrients nutrients={nutrients} title={name} />;
}

import Nutrients from "@/components/nutrients/Nutrients";
import { useMealItem } from "@/lib/db/hooks";
import { scaleNutrients } from "@/shared/nutrition/nutrientShape";
import { useLocalSearchParams } from "expo-router";

export default function MealItemNutrientsScreen() {
  const { mealItemId } = useLocalSearchParams<{
    mealItemId: string;
  }>();
  const mealItem = useMealItem(mealItemId) ?? undefined;
  const nutrients = mealItem
    ? scaleNutrients(mealItem.nutrientsPer100g, mealItem.grams / 100)
    : undefined;
  const name = mealItem?.name ?? "";

  return <Nutrients nutrients={nutrients} title={name} />;
}

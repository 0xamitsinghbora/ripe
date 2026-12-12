import useSafetyGate from "@/lib/body/useSafetyGate";
import Nutrients from "@/components/nutrients/Nutrients";
import { useMealItem } from "@/lib/db/hooks";
import scaleNutrientsPer100g from "@/lib/utils/nutrition/scaleNutrientsPer100g";
import { Href, Redirect, useLocalSearchParams } from "expo-router";

export default function MealItemNutrientsScreen() {
  const { hidesBodyNumbers } = useSafetyGate();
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

  // Eating-disorder gate: no nutrient numbers from any entry point (ISS-021).
  if (hidesBodyNumbers) return <Redirect href={"/app" as Href} />;

  return <Nutrients nutrients={nutrients} title={name} />;
}

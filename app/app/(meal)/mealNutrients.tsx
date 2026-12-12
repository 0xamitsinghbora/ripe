import useSafetyGate from "@/lib/body/useSafetyGate";
import Nutrients from "@/components/nutrients/Nutrients";
import { useMeal } from "@/lib/db/hooks";
import { Href, Redirect, useLocalSearchParams } from "expo-router";

export default function MealNutrientsScreen() {
  const { hidesBodyNumbers } = useSafetyGate();
  const { mealId } = useLocalSearchParams<{
    mealId: string;
  }>();
  const meal = useMeal(mealId);
  const name = meal?.name ?? "";

  // Eating-disorder gate: no nutrient numbers from any entry point (ISS-021).
  if (hidesBodyNumbers) return <Redirect href={"/app" as Href} />;

  return <Nutrients nutrients={meal?.totalNutrients} title={name} />;
}

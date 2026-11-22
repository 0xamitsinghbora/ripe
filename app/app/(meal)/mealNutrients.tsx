import Nutrients from "@/components/nutrients/Nutrients";
import { useMeal } from "@/lib/db/hooks";
import { useLocalSearchParams } from "expo-router";

export default function MealNutrientsScreen() {
  const { mealId } = useLocalSearchParams<{
    mealId: string;
  }>();
  const meal = useMeal(mealId);
  const name = meal?.name ?? "";

  return <Nutrients nutrients={meal?.totalNutrients} title={name} />;
}

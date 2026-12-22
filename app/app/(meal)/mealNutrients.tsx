import { useLocalSearchParams } from "expo-router";
import MealNutrients from "@/components/nutrients/MealNutrients";
import { useMeal, useProfile } from "@/lib/db/hooks";
import { mealTypeLabel } from "@/lib/meal/mealTypes";
import { dayRollover } from "@/shared/domain";

export default function MealNutrientsScreen() {
  const { mealId } = useLocalSearchParams<{ mealId: string }>();
  const meal = useMeal(mealId);
  const rollover = dayRollover(useProfile().data);

  return (
    <MealNutrients
      title={`${mealTypeLabel(meal?.mealType ?? "snack", rollover)} nutrients`}
      what={meal?.name ?? "This meal"}
      calories={meal?.totalMacros?.calories ?? 0}
      nutrients={meal?.totalNutrients}
      day={meal?.createdAt}
    />
  );
}

import MealItem from "@/components/mealItem/MealItem";
import { useMealItem } from "@/lib/db/hooks";
import { useLocalSearchParams } from "expo-router";

export default function MealItemScreen() {
  const { mealItemId } = useLocalSearchParams<{
    mealItemId: string;
  }>();
  const mealItem = useMealItem(mealItemId);

  const isLoading = mealItem === null;

  return (
    <MealItem
      mealItemId={mealItemId}
      name={mealItem?.name.en}
      mealItem={mealItem ?? undefined}
      loading={isLoading}
    />
  );
}

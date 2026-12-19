import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect } from "react";
import MealItem from "@/components/mealItem/MealItem";
import { useMealItem } from "@/lib/db/hooks";
import safeGoBack from "@/lib/ui/safeGoBack";

export default function MealItemScreen() {
  const { mealItemId } = useLocalSearchParams<{ mealItemId: string }>();
  const item = useMealItem(mealItemId);
  const router = useRouter();

  // Removed here, or with its meal: there is nothing left to show.
  const isGone = item === null;
  useEffect(() => {
    if (isGone) safeGoBack(router);
  }, [isGone, router]);

  return item ? <MealItem key={item.id} item={item} /> : null;
}

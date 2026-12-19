import { useMemo } from "react";
import { useAllMealItems, useFavouriteFoods, useFrequentFoods, useProfile, useRecipes, useYesterdayMeals } from "@/lib/db/hooks";
import { toLoggableItem } from "@/lib/db/repositories/foodShortcutsRepository";
import { offlineFoodItem, searchOfflineFoods } from "@/lib/food/offlineFoods";
import { dayRollover } from "@/shared/domain";
import { mealTypeLabel } from "./mealTypes";
import { foodPick, matchingPicks, mealPick, type QuickPick } from "./quickPicks";

/** Shown before anything is typed; all vegetarian, so they suit nearly everyone. */
const COMMON = ["roti", "steamed rice", "dal", "curd", "poha", "idli", "banana", "tea", "paneer", "salad"];

const commonFoods = (): QuickPick[] =>
  matchingPicks(
    COMMON.flatMap((name) => searchOfflineFoods(name, 1)).map((food) => foodPick(offlineFoodItem(food, food.name))),
    "",
  );

/** What the add-by-hand screen can offer for what is typed, by where it comes from. */
export default function useQuickPicks(query: string) {
  const recipes = useRecipes();
  const favouriteFoods = useFavouriteFoods();
  const frequentFoods = useFrequentFoods(10);
  const yesterdayMeals = useYesterdayMeals();
  const allItems = useAllMealItems();
  const rollover = dayRollover(useProfile().data);
  const common = useMemo(() => commonFoods(), []);

  const own = useMemo(() => {
    const saved = recipes.map((recipe) =>
      mealPick(
        `recipe:${recipe.id}`,
        recipe.name,
        recipe.items.length === 1 ? "1 food" : `${recipe.items.length} foods`,
        recipe.items,
        recipe.id,
      ),
    );
    const yesterday = yesterdayMeals.map((meal) =>
      mealPick(
        `meal:${meal.id}`,
        meal.name ?? "Meal",
        `Yesterday, ${mealTypeLabel(meal.mealType ?? "snack", rollover).toLowerCase()}`,
        allItems.filter((item) => item.mealId === meal.id).map(toLoggableItem),
      ),
    );
    return {
      saved,
      yesterday: yesterday.filter((pick) => pick.items.length > 0),
      frequent: frequentFoods.map((food) => foodPick(food.item)),
      favourites: favouriteFoods.map((food) => ({ ...foodPick(food.item), favouriteId: food.id })),
    };
  }, [recipes, yesterdayMeals, frequentFoods, favouriteFoods, allItems, rollover]);

  return useMemo(() => {
    const isSearching = query.trim().length > 0;
    const { saved, yesterday, frequent, favourites } = own;
    const yours = matchingPicks([...saved, ...favourites, ...yesterday, ...frequent], query);
    const yourIds = new Set(yours.map((pick) => pick.id));
    const foods = isSearching
      ? searchOfflineFoods(query, 12).map((food) => foodPick(offlineFoodItem(food, food.name)))
      : common;
    return {
      yours: isSearching ? yours : yours.slice(0, 6),
      foods: foods.filter((pick) => !yourIds.has(pick.id)),
      saved: matchingPicks(saved, query),
      yesterday: matchingPicks(yesterday, query),
      frequent: matchingPicks(frequent, query),
      favourites: matchingPicks(favourites, query),
    };
  }, [own, common, query]);
}

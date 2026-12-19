import type { MealRecipe, RecipeCatalogResponse } from "@/shared/api";
import type { DietPlanMeal } from "@/shared/plans";

export type CatalogRecipe = RecipeCatalogResponse["recipe"];

/** A plate with less than this is a list of spices with no weights, not a light meal. */
const MIN_PLATE_GRAMS = 150;

/** What the weighed ingredients add up to: "150 g" and "1 tsp" is about 150. */
export function plateGrams(ingredients: MealRecipe["ingredients"]): number {
  const sum = ingredients.reduce((total, { amount }) => {
    const match = /^(\d+(?:\.\d+)?)\s*(?:g|ml)\b/i.exec(amount);
    return total + (match ? Number(match[1]) : 0);
  }, 0);
  return Math.max(MIN_PLATE_GRAMS, Math.round(sum));
}

/** A craving's recipe as one dish in a plan slot. Null when its nutrition isn't known. */
export function catalogPlanMeal(recipe: CatalogRecipe, mealType: DietPlanMeal["mealType"]): DietPlanMeal | null {
  if (!recipe.nutrition) return null;
  const { calories, macros } = recipe.nutrition;
  return {
    id: `catalog:${recipe.id}`,
    name: recipe.name,
    mealType,
    foods: [{ name: recipe.name, grams: plateGrams(recipe.ingredients), calories, macros }],
    totalCalories: calories,
    totalMacros: macros,
  };
}

/** "About 440 kcal less than a restaurant plate." Nothing when it isn't lighter. */
export function lighterNote(recipe: CatalogRecipe): string | undefined {
  if (!recipe.usual || !recipe.nutrition) return undefined;
  const less = Math.round((recipe.usual.calories - recipe.nutrition.calories) / 10) * 10;
  return less >= 50 ? `About ${less} kcal less than ${withArticle(recipe.usual.serving)}.` : undefined;
}

function withArticle(serving: string): string {
  return /^(?:an?|the|one|\d)\b/i.test(serving) ? serving : `a ${serving}`;
}

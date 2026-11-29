import type { Food, MealItemInput } from "../domain";
import computeHealthScore from "./computeHealthScore";
import getFoodMacros from "./getFoodMacros";
import getFoodMicros from "./getFoodMicros";
import getFoodNutrients from "./getFoodNutrients";

/** Turns a food record and a weight into a loggable meal item. */
export default function buildMealItemInput(food: Food, grams: number): MealItemInput {
  const healthScore =
    food.healthScore ?? computeHealthScore(food.nutrients, food.macroNutrients);
  const withScore: Food = { ...food, healthScore };

  return {
    foodIdentity: food.identity,
    name: food.name,
    grams,
    macrosPer100g: getFoodMacros(withScore),
    microsPer100g: getFoodMicros(withScore),
    nutrientsPer100g: getFoodNutrients(withScore),
  };
}

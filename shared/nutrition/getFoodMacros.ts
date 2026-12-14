import macrosToKcal from "./macrosToKcal";
import { Food, Macros } from "../domain";

/** Ethanol's energy, kcal per gram. */
const ALCOHOL_KCAL = 7;

export default function getFoodMacros(food: Food): Macros {
  return {
    // Alcohol is energy outside protein, fat and carbs: without it a whisky
    // logged ~0 kcal.
    calories: macrosToKcal(food.macroNutrients) + ALCOHOL_KCAL * (food.nutrients.alcoholEthyl ?? 0),
    protein: food.macroNutrients.protein,
    fat: food.macroNutrients.fat,
    carbs: food.macroNutrients.carbs,
  };
}

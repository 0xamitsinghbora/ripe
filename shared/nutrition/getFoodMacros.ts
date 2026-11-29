import macrosToKcal from "./macrosToKcal";
import { Food, MacrosType } from "../domain";

export default function getFoodMacros(food: Food): MacrosType {
  return {
    calories: macrosToKcal(food.macroNutrients),
    protein: food.macroNutrients.protein,
    fat: food.macroNutrients.fat,
    carbs: food.macroNutrients.carbs,
  };
}

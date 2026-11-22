import macrosToKcal from "../utils/macrosToKcal";
import { Food, MacrosType } from "@/lib/db/types";

export default function getFoodMacros(food: Food): MacrosType {
  return {
    calories: macrosToKcal(food.macroNutrients),
    protein: food.macroNutrients.protein,
    fat: food.macroNutrients.fat,
    carbs: food.macroNutrients.carbs,
  };
}

import { Food, Micros } from "../domain";

export default function getFoodMicros(food: Food): Micros {
  return {
    score: food.healthScore ?? 50,
    fiber: food.nutrients.fiberTotalDietary ?? 0,
    sugar: food.nutrients.sugarsTotal ?? food.nutrients.totalSugars ?? 0,
    sodium: food.nutrients.sodiumNa ?? 0,
  };
}

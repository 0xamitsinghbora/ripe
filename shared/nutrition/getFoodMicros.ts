import { Food, Micros } from "../domain";

import { DEFAULT_HEALTH_SCORE } from "./computeHealthScore";

export default function getFoodMicros(food: Food): Micros {
  return {
    score: food.healthScore ?? DEFAULT_HEALTH_SCORE,
    fiber: food.nutrients.fiberTotalDietary ?? 0,
    sugar: food.nutrients.sugarsTotal ?? food.nutrients.totalSugars ?? 0,
    sodium: food.nutrients.sodiumNa ?? 0,
  };
}

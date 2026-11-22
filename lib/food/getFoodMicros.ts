import { Food, MicrosType } from "@/lib/db/types";

export default function getFoodMicros(food: Food): MicrosType {
  return {
    score: food.healthScore ?? 50,
    fiber: food.nutrients.fiberTotalDietary ?? 0,
    sugar: food.nutrients.sugarsTotal ?? food.nutrients.totalSugars ?? 0,
    sodium: food.nutrients.sodiumNa ?? 0,
  };
}

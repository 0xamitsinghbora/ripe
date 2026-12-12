import { NutrientsType } from "@/lib/db/types";
import { scaleNutrients } from "@/shared/nutrition/nutrientShape";

type Params = {
  grams: number;
  nutrientsPer100g: NutrientsType;
};

export default function scaleNutrientsPer100g({ nutrientsPer100g, grams }: Params): NutrientsType {
  return scaleNutrients(nutrientsPer100g, grams / 100);
}

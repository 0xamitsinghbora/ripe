import { Macros } from "@/shared/domain";

type Params = {
  grams: number;
  macrosPer100g: Macros;
};

export default function scaleMacrosPer100g({
  macrosPer100g,
  grams,
}: Params): Macros {
  const factor = grams / 100;
  return {
    calories: macrosPer100g.calories * factor,
    protein: macrosPer100g.protein * factor,
    fat: macrosPer100g.fat * factor,
    carbs: macrosPer100g.carbs * factor,
  };
}

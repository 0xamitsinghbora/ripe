import { Micros } from "@/shared/domain";

type Params = {
  grams: number;
  microsPer100g: Micros;
};

export default function scaleMicrosPer100g({
  microsPer100g,
  grams,
}: Params): Micros {
  const factor = grams / 100;
  return {
    score: microsPer100g.score,
    fiber: microsPer100g.fiber * factor,
    sugar: microsPer100g.sugar * factor,
    sodium: microsPer100g.sodium * factor,
  };
}

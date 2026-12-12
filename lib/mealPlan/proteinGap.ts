import type { DietaryPreference, PlanNutrition } from "@/shared/plans";

/**
 * How far a plan day falls short of its protein target, when it's worth
 * saying (ISS-027): a vegan day with a soy allergy could miss by 20 g while
 * the header still read as if the target were met. Small misses (under 10%
 * or 8 g) are rounding and portions, not worth a warning.
 */
export function proteinGap(have: number, target: number): number | null {
  const short = target - have;
  if (target <= 0 || short < 8 || short < target * 0.1) return null;
  return Math.round(short);
}

const PLANT_BASED_DIETS = new Set<DietaryPreference>(["vegetarian", "veg", "jain", "vegan"]);

export type MicroGapInfo = {
  veganB12Target?: number;
  vegB12Gap?: { have: number; target: number };
  ironGap?: { have: number; target: number };
};

/**
 * Detects meaningful iron and vitamin B12 shortfalls on plant-based / tight-budget
 * plan days so the UI flags them honestly rather than hiding nutrient gaps (TC-X-13, ISS-099).
 */
export function microGapsForDay(
  dietaryPreference: DietaryPreference | undefined,
  nutrition: PlanNutrition | undefined,
): MicroGapInfo {
  if (!nutrition) return {};
  const b12Min = nutrition.nutrientTargets?.b12?.min ?? 2.4;
  const b12Have = nutrition.nutrients?.b12 ?? 0;
  const ironMin = nutrition.nutrientTargets?.iron?.min ?? 19;
  const ironHave = nutrition.nutrients?.iron ?? 0;
  const isPlantDiet = dietaryPreference ? PLANT_BASED_DIETS.has(dietaryPreference) : false;

  const out: MicroGapInfo = {};
  if (dietaryPreference === "vegan" && b12Have < b12Min) {
    out.veganB12Target = b12Min;
  } else if (isPlantDiet && b12Have < b12Min * 0.85) {
    out.vegB12Gap = {
      have: Math.round(b12Have * 10) / 10,
      target: Math.round(b12Min * 10) / 10,
    };
  }
  if (isPlantDiet && ironHave < ironMin * 0.85) {
    out.ironGap = {
      have: Math.round(ironHave * 10) / 10,
      target: Math.round(ironMin * 10) / 10,
    };
  }
  return out;
}

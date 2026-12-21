import { formatInteger, round1 } from "@/shared/math";
import type { DietaryPreference, PlanNutrition } from "@/shared/plans";

/**
 * How far a plan day falls short of its protein target, when it's worth
 * saying: a vegan day with a soy allergy could miss by 20 g while
 * the header still read as if the target were met. Small misses (under 10%
 * or 8 g) are rounding and portions, not worth a warning.
 */
export function proteinGap(have: number, target: number): number | null {
  const short = target - have;
  if (target <= 0 || short < 8 || short < target * 0.1) return null;
  return Math.round(short);
}

/**
 * Plain-language explanation and actionable next step when a planned day
 * falls meaningfully short of its protein goal.
 */
export function proteinGapNote(options: {
  have: number;
  target: number;
  mealCount: number;
  diet?: DietaryPreference;
  isFasting?: boolean;
  noKitchen?: boolean;
}): string | undefined {
  const short = proteinGap(options.have, options.target);
  if (short === null) return undefined;
  if (options.mealCount === 0) {
    return "No meals matched your current setup. Tap ⋯ → Regenerate plan to adjust your food settings.";
  }

  const { diet, isFasting, noKitchen } = options;
  let action: string;
  if (isFasting) {
    action =
      diet === "vegan"
        ? "Add peanuts, makhana, or nuts, or swap a meal."
        : "Add curd, paneer, or peanuts, or swap a meal.";
  } else if (diet === "vegan") {
    action = "Add roasted chana, soy nuts, or a plant protein shake, or swap a meal.";
  } else if (noKitchen) {
    action =
      diet === "vegetarian" || diet === "jain"
        ? "Add ready-to-eat protein like curd, paneer, roasted chana, or a protein shake."
        : "Add easy protein like boiled eggs, curd, paneer, or a protein shake.";
  } else {
    action =
      diet === "vegetarian" || diet === "jain"
        ? "Add an extra serving of curd, paneer, or roasted chana, or swap a meal."
        : "Add boiled eggs, grilled chicken, curd, or paneer, or swap a meal.";
  }

  return `Planned protein is ${Math.round(options.have)} g vs your ${Math.round(options.target)} g goal (${short} g short). ${action}`;
}

/**
 * Plain-language note when a day's total (even after rebalancing) still
 * misses its calorie target (>7%, matching engine TOLERANCE.kcal, and >=100 kcal)
 * or carb target (>15% and >=20 g).
 */
export function planTargetGapNote(options: {
  totalKcal: number;
  targetKcal: number;
  carbs?: number;
  targetCarbs?: number;
  rebalanced?: boolean;
}): string | undefined {
  const { totalKcal, targetKcal, carbs, targetCarbs, rebalanced } = options;
  if (targetKcal <= 0 || totalKcal <= 0) return undefined;
  const kcalDiff = totalKcal - targetKcal;
  if (Math.abs(kcalDiff) > targetKcal * 0.07 && Math.abs(kcalDiff) >= 100) {
    const gap = Math.round(Math.abs(kcalDiff));
    const direction = kcalDiff < 0 ? "under" : "over";
    const verb = rebalanced ? "Today's total is" : "This plan day totals";
    const fix =
      kcalDiff < 0
        ? "Swap a meal or add a snack to reach your target."
        : "Swap a meal for a lighter option if you want to stay closer.";
    return `${verb} ${formatInteger(Math.round(totalKcal))} kcal vs your ${formatInteger(Math.round(targetKcal))} kcal target (${formatInteger(gap)} kcal ${direction}). ${fix}`;
  }
  if (carbs !== undefined && targetCarbs !== undefined && targetCarbs > 0) {
    const carbDiff = carbs - targetCarbs;
    if (Math.abs(carbDiff) > targetCarbs * 0.15 && Math.abs(carbDiff) >= 20) {
      const gap = Math.round(Math.abs(carbDiff));
      const direction = carbDiff < 0 ? "short" : "over";
      return `Planned carbs are ${Math.round(carbs)} g vs your ${Math.round(targetCarbs)} g target (${gap} g ${direction}). Swap a meal to adjust.`;
    }
  }
  return undefined;
}

const PLANT_BASED_DIETS = new Set<DietaryPreference>(["vegetarian", "jain", "vegan"]);

type MicroGapInfo = {
  veganB12Target?: number;
  vegB12Gap?: { have: number; target: number };
  ironGap?: { have: number; target: number };
};

/**
 * Detects meaningful iron and vitamin B12 shortfalls on plant-based / tight-budget
 * plan days so the UI flags them honestly rather than hiding nutrient gaps.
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
      have: round1(b12Have),
      target: round1(b12Min),
    };
  }
  if (isPlantDiet && ironHave < ironMin * 0.85) {
    out.ironGap = {
      have: round1(ironHave),
      target: round1(ironMin),
    };
  }
  return out;
}

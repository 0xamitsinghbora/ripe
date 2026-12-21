import type { ProfileData } from "../domain";
import computeProteinTarget, { type ProteinInputs } from "./computeProteinTarget";

type Params = Omit<ProteinInputs, "goal"> & {
  goal: ProfileData["goal"];
  calorieTarget: number;
  /** PCOS, prediabetes, hypothyroidism: raise healthy fat share to moderate carbs. */
  lifestyleManaged?: boolean;
};

/**
 * Fat never goes under this share of calories: the bottom of ICMR-NIN's
 * 20–30% (WHO's too). Cuts aim a little above it, so rounding the grams
 * can't land at 19.9%.
 */
const FAT_FLOOR_PERCENT = 0.2;
const FAT_PERCENT = { lose: 0.22, maintain: 0.25, gain: 0.3 };
const LIFESTYLE_FAT_PERCENT = { lose: 0.28, maintain: 0.28, gain: 0.3 };

export default function computeMacroTargets(params: Params) {
  const { weight, goal, calorieTarget, lifestyleManaged } = params;
  let protein = computeProteinTarget(params);
  // When calories are too tight for everything, protein falls back to what
  // maintaining would need, never under it.
  const minProtein = computeProteinTarget({ ...params, goal: "maintain" });

  // Spec hormonal fat floor: >= 0.7 g/kg on cuts, >= 0.8 g/kg otherwise (and >= 20% kcal).
  const minFatPerKg = goal === "lose" ? 0.7 : 0.8;
  const fatPercent = (lifestyleManaged ? LIFESTYLE_FAT_PERCENT : FAT_PERCENT)[goal];

  // Whole grams, rounded up, so the share is never under the floor.
  const fatMinG = Math.max(minFatPerKg * weight, Math.ceil((calorieTarget * FAT_FLOOR_PERCENT) / 9));
  const fatFromPercentG = (calorieTarget * fatPercent) / 9;
  let fat = Math.max(fatMinG, fatFromPercentG);

  const proteinKcal = protein * 4;
  const fatKcal = fat * 9;
  let carbKcal = calorieTarget - proteinKcal - fatKcal;

  if (carbKcal < 0) {
    fat = fatMinG;
    const fatKcalMin = fat * 9;
    carbKcal = calorieTarget - proteinKcal - fatKcalMin;

    if (carbKcal < 0) {
      protein = Math.min(protein, minProtein);
      const proteinKcalMin = protein * 4;
      carbKcal = calorieTarget - proteinKcalMin - fatKcalMin;
    }
  }

  const carbs = Math.max(0, carbKcal / 4);

  return {
    protein: Math.round(protein),
    fat: Math.round(fat),
    carbs: Math.round(carbs),
  };
}

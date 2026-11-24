import { NutritionProfileData } from "@/lib/db/types";

type Params = {
  weight: number;
  training: NutritionProfileData["training"];
  goal: NutritionProfileData["goal"];
  calorieTarget: number;
  bodyFat: number;
};

export default function computeMacroTargets({
  weight,
  training,
  goal,
  calorieTarget,
  bodyFat,
}: Params) {
  const lbm = weight * (1 - bodyFat / 100);

  let trainingBias = -0.1;
  if (training === "lifting" || training === "both") {
    trainingBias = 0.1;
  } else if (training === "cardio") {
    trainingBias = 0.0;
  }

  const basePerKgLbm = goal === "lose" ? 2.6 : 2.4;

  const maxProteinPerKgLbm = 2.6;
  const minProteinPerKgLbm = 2.0;
  const proteinPerKgLbm = Math.max(
    minProteinPerKgLbm,
    Math.min(maxProteinPerKgLbm, basePerKgLbm + trainingBias)
  );
  let protein = proteinPerKgLbm * lbm;

  const minFatPerKg = goal === "lose" ? 0.6 : 0.8;
  let fatPercent = 0.25;
  if (goal === "lose") {
    fatPercent = 0.2;
  } else if (goal === "gain") {
    fatPercent = 0.3;
  }

  const fatMinG = minFatPerKg * weight;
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
      protein = minProteinPerKgLbm * lbm;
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

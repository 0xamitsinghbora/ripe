import { ProfileData } from "@/lib/db/types";

type Params = {
  goal: ProfileData["goal"];
  weightChangeRate: number;
  maintenanceCalories: number;
  sex: ProfileData["sex"];
  bmr: number;
  age: number;
};

export const kcalPerKg = 7700;
const minKcalMale = 1600;
const minKcalFemale = 1200;

export default function computeCalorieTarget({
  goal,
  weightChangeRate,
  maintenanceCalories,
  sex,
  bmr,
  age,
}: Params) {
  const safeRate = Math.min(Math.max(weightChangeRate, 0), 1.5);
  const rateKgPerWeek = goal === "maintain" ? 0 : safeRate;
  const dailyDelta = rateKgPerWeek * (kcalPerKg / 7);

  const maxDeficit = maintenanceCalories * 0.3;
  const maxSurplus = maintenanceCalories * 0.2;

  let appliedDelta = 0;
  if (goal === "lose") {
    appliedDelta = Math.max(0, Math.min(dailyDelta, maxDeficit));
  } else if (goal === "gain") {
    appliedDelta = Math.max(0, Math.min(dailyDelta, maxSurplus));
  }

  let rawTargetCalories = maintenanceCalories;
  if (goal === "lose") {
    rawTargetCalories = maintenanceCalories - appliedDelta;
  } else if (goal === "gain") {
    rawTargetCalories = maintenanceCalories + appliedDelta;
  }

  const minAbsolute = sex === "male" ? minKcalMale : minKcalFemale;
  // Adults never go under resting needs; people still growing stay above them.
  const minDynamic = bmr * (age < 18 ? 1.15 : 1);
  const targetCalories = Math.max(minAbsolute, minDynamic, rawTargetCalories);

  // A floor may shrink a deficit, but never turn it into a surplus.
  return goal === "lose" ? Math.min(targetCalories, maintenanceCalories) : targetCalories;
}

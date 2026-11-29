import type { NutritionProfileData, Targets } from "@/lib/db/types";
import getAge from "../utils/getAge";
import macrosToKcal from "@/shared/nutrition/macrosToKcal";
import computeBmr from "./computeBmr";
import computeCalorieTarget from "./computeCalorieTarget";
import computeExerciseCalories from "./computeExerciseCalories";
import computeMacroTargets from "./computeMacroTargets";
import computeMaintenanceCalories from "./computeMaintenanceCalories";
import getNeatMultiplier from "./getNeatMultiplier";

/** The profile fields required to compute nutrition targets. */
export type NutritionInputs = Pick<
  NutritionProfileData,
  | "sex"
  | "birthDate"
  | "height"
  | "weight"
  | "activityLevel"
  | "weeklyWorkouts"
  | "training"
  | "goal"
  | "liftingExperience"
  | "cardioExperience"
  | "weightChangeRate"
> & {
  /** Percent, from `assessBody`. */
  bodyFat: number;
  /** Measured burn over the formula's; 1 when unknown. */
  energyFactor?: number;
};

/** Maintenance and target calories; the body projection uses these too. */
export function computeEnergy(data: NutritionInputs) {
  const age = getAge(new Date(data.birthDate));
  const bmr = computeBmr({ age, ...data });
  const formula = computeMaintenanceCalories({
    bmr,
    neatMultiplier: getNeatMultiplier(data),
    exerciseCalories: computeExerciseCalories(data),
  });
  const maintenance = formula * (data.energyFactor ?? 1);
  const target = computeCalorieTarget({ ...data, age, bmr, maintenanceCalories: maintenance });
  return { maintenance, target };
}

/**
 * Computes daily nutrition targets from a completed profile. Client-side port
 * of the former convex/nutrition/computeNutritionTargets query.
 */
export default function computeNutritionTargets(data: NutritionInputs): Targets {
  const { target: calorieTarget } = computeEnergy(data);
  const macroTargets = computeMacroTargets({
    ...data,
    calorieTarget,
  });

  return {
    calories: macrosToKcal(macroTargets),
    ...macroTargets,
  };
}

import type { NutritionProfileData, Targets } from "@/lib/db/types";
import getAge from "../utils/getAge";
import macrosToKcal from "../utils/macrosToKcal";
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
>;

/**
 * Computes daily nutrition targets from a completed profile. Client-side port
 * of the former convex/nutrition/computeNutritionTargets query.
 */
export default function computeNutritionTargets(data: NutritionInputs): Targets {
  const age = getAge(new Date(data.birthDate));
  const bmr = computeBmr({ age, ...data });
  const neatMultiplier = getNeatMultiplier({ ...data });
  const exerciseCalories = computeExerciseCalories({ ...data });
  const maintenanceCalories = computeMaintenanceCalories({
    bmr,
    neatMultiplier,
    exerciseCalories,
  });
  const calorieTarget = computeCalorieTarget({
    ...data,
    bmr,
    maintenanceCalories,
  });
  const macroTargets = computeMacroTargets({
    ...data,
    age,
    calorieTarget,
  });

  return {
    calories: macrosToKcal(macroTargets),
    ...macroTargets,
  };
}

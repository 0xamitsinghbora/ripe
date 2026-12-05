import assessBody from "@/lib/body/assessBody";
import { isProtected } from "@/lib/body/safety";
import type { ProfileData } from "@/lib/db/types";
import type { NutritionInputs } from "./computeNutritionTargets";

type Source = Pick<
  ProfileData,
  | "sex"
  | "birthDate"
  | "height"
  | "weight"
  | "activityLevel"
  | "goal"
  | "weightChangeRate"
  | "resistanceTrainingExperience"
  | "neck"
  | "waist"
  | "hip"
  | "look"
  | "tapeWeight"
  | "trouser"
  | "country"
  | "safety"
  | "energyFactor"
>;

/**
 * Workouts already part of each activity answer. The profile's own
 * `weeklyWorkouts` is a plan for the future, so it doesn't count as burned.
 */
const WORKOUTS = {
  sedentary: "0-2",
  lightly_active: "0-2",
  moderately_active: "3-5",
  very_active: "6+",
} as const;

/** The one place a profile becomes inputs for the nutrition engine. */
export default function buildNutritionInputs(data: Source): NutritionInputs {
  const steady = isProtected(data);
  return {
    sex: data.sex,
    birthDate: data.birthDate,
    height: data.height,
    weight: data.weight,
    activityLevel: data.activityLevel,
    weeklyWorkouts: WORKOUTS[data.activityLevel],
    training: data.activityLevel === "sedentary" ? "none" : "both",
    goal: steady ? "maintain" : data.goal,
    liftingExperience: data.resistanceTrainingExperience ?? "beginner",
    cardioExperience: "beginner",
    weightChangeRate: data.weightChangeRate,
    bodyFat: assessBody(data).bodyFat,
    energyFactor:
      !steady && data.energyFactor?.activityLevel === data.activityLevel
        ? data.energyFactor.value : 1,
  };
}

import buildNutritionInputs from "@/shared/nutrition/buildNutritionInputs";
import { computeEnergy, computeNutritionTargetsDetail } from "@/shared/nutrition/computeNutritionTargets";
import type { ProfileData } from "@/shared/domain";

type Answers = Omit<ProfileData, "sex" | "activityLevel" | "goal" | "resistanceTrainingExperience"> &
  Partial<Pick<ProfileData, "sex" | "activityLevel" | "goal" | "resistanceTrainingExperience">>;

/** The answers so far, with typical values for the few that may be missing. */
export function answeredPerson(data: Answers) {
  return {
    ...data,
    sex: data.sex ?? ("male" as const),
    activityLevel: data.activityLevel ?? ("moderately_active" as const),
    goal: data.goal ?? ("maintain" as const),
  };
}

/** The plan's numbers from the answers, worked out when shown so a changed answer always counts. */
export function planTargets(data: Answers, now: number) {
  const inputs = buildNutritionInputs(
    {
      ...answeredPerson(data),
      adaptationStartedAt: data.adaptationStartedAt ?? data.phaseStartedAt ?? now,
    },
    now,
  );
  return {
    detail: computeNutritionTargetsDetail(inputs),
    /** What the body uses in a day, kcal. */
    maintenance: Math.round(computeEnergy(inputs).maintenance),
  };
}

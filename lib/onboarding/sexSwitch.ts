import type { ProfileData } from "@/shared/domain";

/**
 * Updates `sex` on onboarding profile data and clears sex-specific answers
 * whenever the user switches from one sex to the other.
 */
export function applySexSelection<T extends Partial<ProfileData>>(
  prev: T,
  nextSex: ProfileData["sex"],
): T {
  if (prev.sex === nextSex) return { ...prev, sex: nextSex };
  const conditions =
    nextSex === "male" && prev.lifestyleConditions
      ? prev.lifestyleConditions.filter((c) => c !== "pcos")
      : prev.lifestyleConditions;
  return {
    ...prev,
    sex: nextSex,
    pushups: undefined,
    resistanceTrainingExperience: undefined,
    trouser: undefined,
    look: undefined,
    goalBodyFat: undefined,
    goalExtraMuscle: undefined,
    maternity: undefined,
    menopauseStage: undefined,
    ...(prev.lifestyleConditions ? { lifestyleConditions: conditions } : {}),
  };
}

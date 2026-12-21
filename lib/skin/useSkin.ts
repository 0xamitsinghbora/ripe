import { useCallback, useMemo } from "react";
import { trackEvent } from "@/lib/analytics";
import { useProfile } from "@/lib/db/hooks";
import { getActiveMealPlan, saveActiveMealPlan } from "@/lib/db/repositories/mealPlanRepository";
import { getProfile, setSkinConcerns } from "@/lib/db/repositories/profileRepository";
import { generatePersonalizedMealPlan } from "@/lib/mealPlan/generateMealPlan";
import { runPlanGeneration } from "@/lib/plans/planGeneration";
import { maternityOf, normalizeSkinConcerns, type SkinConcern } from "@/shared/domain";
import { skinFoodFocus } from "@/shared/skin/skinFood";
import { skinRoutine } from "@/shared/skin/skinRoutine";

/**
 * Reads and updates the user's skin concerns through the profile repository,
 * logs `skin_concerns_set`, and refreshes the active meal plan when one exists.
 */
export default function useSkin() {
  const profile = useProfile();
  const data = profile.data;
  const raw = data?.skinConcerns;
  const hasAnswer = raw !== undefined;
  const concerns = useMemo(() => normalizeSkinConcerns(raw), [raw]);
  const maternity = Boolean(maternityOf(data));

  const focus = useMemo(() => skinFoodFocus(concerns), [concerns]);
  const routine = useMemo(() => skinRoutine(concerns, { maternity }), [concerns, maternity]);

  const saveConcerns = useCallback((next: readonly SkinConcern[] | undefined) => {
    const normalized = next === undefined ? undefined : normalizeSkinConcerns(next);
    setSkinConcerns(normalized);
    const tracked = normalized ?? [];
    trackEvent("skin_concerns_set", { count: tracked.length, concerns: tracked });

    const existingPlan = getActiveMealPlan();
    const updatedProfile = getProfile();
    const updatedData = updatedProfile.data;
    if (!existingPlan || !updatedData) return;

    void runPlanGeneration("meal", {
      errorMessage: "Saved your skin concerns. Couldn't refresh your meal plan right now.",
      generate: () =>
        generatePersonalizedMealPlan({
          dietaryPreference: updatedData.dietaryPreference ?? existingPlan.dietaryPreference ?? "none",
          culinaryPreference: updatedData.culinaryPreference ?? "auto",
          allergies: (updatedData.allergies ?? []).filter((a) => a !== "none"),
          monthlyBudget: updatedData.monthlyBudget ?? existingPlan.monthlyBudget ?? "moderate",
          mealsPerDay: updatedData.mealsPerDay ?? existingPlan.days[0]?.meals.length,
          avoidFoods: updatedData.dislikedFoods?.length ? updatedData.dislikedFoods : undefined,
          targetCalories: updatedProfile.targets.calories,
          targetMacros: {
            protein: updatedProfile.targets.protein,
            fat: updatedProfile.targets.fat,
            carbs: updatedProfile.targets.carbs,
          },
          profile: updatedData,
        }),
      save: saveActiveMealPlan,
    });
  }, []);

  return {
    hasAnswer,
    concerns,
    focus,
    routine,
    saveConcerns,
  };
}

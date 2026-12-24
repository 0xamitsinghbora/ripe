import { useCallback, useMemo } from "react";
import { trackEvent } from "@/lib/analytics";
import { useProfile } from "@/lib/db/hooks";
import { getActiveMealPlan, saveActiveMealPlan } from "@/lib/db/repositories/mealPlanRepository";
import { getProfile, setSkinConcerns } from "@/lib/db/repositories/profileRepository";
import {
  EMPTY_OWNED_PRODUCTS,
  EMPTY_PAUSED_ACTIVES,
  EMPTY_PROFILE_EXTRAS,
  SKIN_OWNED_PRODUCTS_KEY,
  SKIN_PAUSED_ACTIVES_KEY,
  SKIN_PROFILE_EXTRAS_KEY,
  type SkinProfileExtras,
} from "@/lib/db/repositories/skinRepository";
import { generatePersonalizedMealPlan } from "@/lib/mealPlan/generateMealPlan";
import { runPlanGeneration } from "@/lib/plans/planGeneration";
import { useStoredJson } from "@/lib/storage/mmkv";
import { maternityOf, normalizeSkinConcerns, type SkinConcern } from "@/shared/domain";
import { productSpecsFor } from "@/shared/skin/productSpecs";
import { skinFoodFocus } from "@/shared/skin/skinFood";
import {
  inferSkinClimate,
  skinRoutine,
  type SkinOwnedProduct,
  type SkinStepKind,
} from "@/shared/skin/skinRoutine";

/**
 * Reads and updates the user's skin concerns, local climate/budget extras,
 * owned products, and paused actives. Deterministic routine & product specs
 * update immediately and refresh the active meal plan when concerns change.
 */
export default function useSkin() {
  const profile = useProfile();
  const data = profile.data;
  const raw = data?.skinConcerns;
  const hasAnswer = raw !== undefined;
  const concerns = useMemo(() => normalizeSkinConcerns(raw), [raw]);
  const maternity = Boolean(maternityOf(data));

  const [extras, setExtras] = useStoredJson<SkinProfileExtras>(
    SKIN_PROFILE_EXTRAS_KEY,
    EMPTY_PROFILE_EXTRAS,
  );
  const [ownedProducts, setOwnedProducts] = useStoredJson<SkinOwnedProduct[]>(
    SKIN_OWNED_PRODUCTS_KEY,
    EMPTY_OWNED_PRODUCTS,
  );
  const [pausedActives, setPausedActives] = useStoredJson<string[]>(
    SKIN_PAUSED_ACTIVES_KEY,
    EMPTY_PAUSED_ACTIVES,
  );

  const focus = useMemo(() => skinFoodFocus(concerns), [concerns]);
  const effectiveClimate = useMemo(
    () =>
      extras.climate ??
      inferSkinClimate({ indianRegion: data?.indianRegion, country: data?.country }),
    [extras.climate, data?.indianRegion, data?.country],
  );
  const routine = useMemo(
    () =>
      skinRoutine(concerns, {
        maternity,
        climate: effectiveClimate,
        toneBand: extras.toneBand,
        fragranceFree: extras.fragranceFree,
        ownedProducts,
        pausedActives,
      }),
    [concerns, maternity, effectiveClimate, extras.toneBand, extras.fragranceFree, ownedProducts, pausedActives],
  );
  const productSpecs = useMemo(
    () =>
      productSpecsFor(concerns, {
        maternity,
        climate: effectiveClimate,
        toneBand: extras.toneBand,
        fragranceFree: extras.fragranceFree,
      }),
    [concerns, maternity, effectiveClimate, extras.toneBand, extras.fragranceFree],
  );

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

  const updateExtras = useCallback(
    (patch: Partial<SkinProfileExtras>) => {
      setExtras({ ...extras, ...patch });
    },
    [extras, setExtras],
  );

  const saveOwnedProduct = useCallback(
    (input: { stepKind: SkinStepKind; label: string; activeKey?: string }) => {
      const trimmed = input.label.trim();
      if (!trimmed) return;
      const filtered = ownedProducts.filter((item) => item.stepKind !== input.stepKind);
      const next: SkinOwnedProduct[] = [
        {
          id: `${input.stepKind}-${Date.now()}`,
          stepKind: input.stepKind,
          label: trimmed,
          ...(input.activeKey ? { activeKey: input.activeKey } : {}),
          startedAt: new Date().toISOString(),
        },
        ...filtered,
      ].slice(0, 20);
      setOwnedProducts(next);
    },
    [ownedProducts, setOwnedProducts],
  );

  const removeOwnedProduct = useCallback(
    (stepKind: SkinStepKind) => {
      setOwnedProducts(ownedProducts.filter((item) => item.stepKind !== stepKind));
    },
    [ownedProducts, setOwnedProducts],
  );

  const pauseActives = useCallback(
    (keys: readonly string[]) => {
      if (keys.length === 0) return;
      setPausedActives([...new Set([...pausedActives, ...keys])]);
    },
    [pausedActives, setPausedActives],
  );

  const resumeActives = useCallback(() => {
    setPausedActives([]);
  }, [setPausedActives]);

  return {
    hasAnswer,
    concerns,
    maternity,
    extras,
    effectiveClimate,
    ownedProducts,
    pausedActives,
    focus,
    routine,
    productSpecs,
    saveConcerns,
    updateExtras,
    saveOwnedProduct,
    removeOwnedProduct,
    pauseActives,
    resumeActives,
  };
}

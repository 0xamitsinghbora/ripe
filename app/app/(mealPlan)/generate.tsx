import React, { startTransition, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { BackHandler, StyleSheet, Switch, View } from "react-native";
import { Href, useRouter } from "expo-router";
import Animated, {
  EntryAnimationsValues,
  ExitAnimationsValues,
  LayoutAnimation,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

import DietGenerating from "@/components/diet/DietGenerating";
import {
  getAllergyOptions,
  getBudgetOptions,
  dietForPicker,
  getCulinaryOptions,
  getDietaryOptions,
  getOtherCuisineOptions,
  getRegionOptions,
  isIndianCuisine,
  normalizeCulinaryChoice,
  type RegionChoice,
} from "@/components/mealPlan/planOptions";
import { useTranslation } from "@/lib/i18n";
import { space } from "@/lib/ui/tokens";
import OnboardingSectionLayout from "@/components/onboarding/OnboardingSectionLayout";
import OnboardingStepLayout from "@/components/onboarding/OnboardingStepLayout";
import OnboardingStep from "@/components/onboarding/OnboardingStep";
import { ADVANCE_DELAY_MS } from "@/components/onboarding/OnboardingAdvance";
import Button from "@/components/ui/Button";
import ErrorBanner from "@/components/ui/ErrorBanner";
import Select from "@/components/ui/Select";
import Surface from "@/components/ui/Surface";
import TextInput from "@/components/ui/TextInput";
import Text from "@/components/ui/Text";
import getColor from "@/lib/ui/getColor";
import { useMealPlan, useProfile } from "@/lib/db/hooks";
import { updateProfileData } from "@/lib/db/repositories/profileRepository";
import { getAdaptationStepUpdate } from "@/lib/nutrition/adaptation";
import { saveActiveMealPlan } from "@/lib/db/repositories/mealPlanRepository";
import { dietIncludesMeat, generatePersonalizedMealPlan } from "@/lib/mealPlan/generateMealPlan";
import { parsePlanConstraints } from "@/lib/api/client";
import { canUseAiBatchPrep } from "@/lib/mealPlan/batchPrep";
import { getSubscriptionStatus } from "@/lib/subscription/subscription";
import { checkMealPlanFeasibility, parsePlanConstraintNote } from "@/shared/planning";
import MeatDaysPicker from "@/components/mealPlan/MeatDaysPicker";
import FoodDislikePicker from "@/components/mealPlan/FoodDislikePicker";
import AppliancePicker from "@/components/mealPlan/AppliancePicker";
import CookingPicker, { type CookingSettings } from "@/components/mealPlan/CookingPicker";
import PantryPicker from "@/components/mealPlan/PantryPicker";
import { Building2Icon, CoffeeIcon, MapPinIcon, MoonStarIcon, SunIcon, UtensilsIcon } from "lucide-react-native";
import type { SelectOption } from "@/components/ui/Select";
import {
  DEFAULT_KITCHEN_APPLIANCES,
  PRICED_STAPLES,
  type CityTier,
  type KitchenAppliance,
  type PantryStaple,
  type PricedStaple,
  type StaplePrices,
} from "@/shared/domain";
import {
  idealMealsPerDay,
  MEALS_PER_DAY_OPTIONS,
  resolveMealsPerDay,
  type MealsPerDay,
} from "@/shared/plans/idealMealsPerDay";
import { track } from "@/lib/analytics";
import {
  DietaryPreference,
  CulinaryPreference,
  getBudgetLabel,
  getCulinaryMeta,
  getDietaryPreferenceLabel,
} from "@/lib/mealPlan/labels";
import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import { getUserLocaleInfo } from "@/lib/units/localization";
import { haptic } from "@/lib/ui/haptics";
import logError from "@/lib/utils/logError";
import useThemedStyles from "@/lib/ui/useThemedStyles";

const CHECKLIST_KEYS = ["macros", "diet", "cuisine", "allergens", "budget"] as const;

/**
 * Steps: diet, cuisine, allergies, foods to leave out, kitchen (meals a day
 * and appliances), time and cooking (minutes, who cooks, leftovers), budget.
 */
const STEP_COUNT = 7;
const COOKING_STEP = 5;
const BUDGET_STEP = 6;
const LAST_STEP = STEP_COUNT - 1;
/**
 * A regenerate opens on a summary of the last plan's settings: change one and
 * come back, instead of walking all the steps again.
 */
const SUMMARY = -1;

export default function GenerateMealPlanScreen() {
  const styles = useThemedStyles(makeStyles);
  const router = useRouter();
  const profile = useProfile();
  const currentData = profile.data;
  /** The plan being replaced, when this is a regenerate. */
  const currentPlan = useMealPlan();
  const { t } = useTranslation();
  const stageChecklist = CHECKLIST_KEYS.map((k) => t(`planGen.check.${k}`));

  const localeInfo = useMemo(
    () => getUserLocaleInfo(currentData?.country),
    [currentData?.country]
  );

  /** In India the region is the question; other cuisines wait behind a button. */
  const livesInIndia = isIndianCuisine("auto", currentData?.country);

  const transitionDirection = useSharedValue<-1 | 0 | 1>(0);
  // Settings saved and a plan to replace: start on the summary.
  const [step, setStep] = useState(() => (currentPlan && currentData?.dietaryPreference ? SUMMARY : 0));
  /** A step opened from the summary goes back to it, not on to the next. */
  const [fromSummary, setFromSummary] = useState(false);
  const openStep = (target: number) => {
    transitionDirection.value = 1;
    setFromSummary(true);
    setStep(target);
  };
  const backToSummary = (direction: -1 | 1) => {
    transitionDirection.value = direction;
    setFromSummary(false);
    setStep(SUMMARY);
  };

  // Nothing is picked for someone who hasn't chosen: "No preference" picked
  // in advance meant a vegetarian could tap Next and get chicken.
  const [pickedDiet, setDietaryPreference] = useState<DietaryPreference | undefined>(() =>
    dietForPicker(currentData?.dietaryPreference, currentData?.country),
  );
  const dietaryPreference: DietaryPreference = pickedDiet ?? "none";
  // Built each render so labels follow the active language; examples follow the diet.
  const culinaryOptions = getCulinaryOptions(currentData?.country, dietaryPreference);

  const [meatDays, setMeatDays] = useState<number[] | undefined>(currentData?.meatDays);

  // The country's own cuisine is listed only as "auto", so a saved "indian"
  // in India shows as that option.
  const [culinaryPreference, setCulinaryPreference] = useState<CulinaryPreference>(() =>
    normalizeCulinaryChoice(
      (currentData?.culinaryPreference as CulinaryPreference | undefined) ?? "auto",
      currentData?.country,
    )
  );

  const [region, setRegion] = useState<RegionChoice>(currentData?.indianRegion ?? "all");
  const showRegion = isIndianCuisine(culinaryPreference, currentData?.country);
  const [showOtherCuisines, setShowOtherCuisines] = useState(livesInIndia && !showRegion);
  /** The region to save: unset for "all", or when the plan isn't Indian food. */
  const indianRegion = showRegion && region !== "all" ? region : undefined;

  const [selectedAllergies, setSelectedAllergies] = useState<string[]>(() => {
    if (currentData?.allergies && currentData.allergies.length > 0) {
      return currentData.allergies;
    }
    return ["none"];
  });

  const customAllergyRef = useRef("");
  const [summaryVersion, setSummaryVersion] = useState(0);

  const [dislikedFoods, setDislikedFoods] = useState<string[]>(() => currentData?.dislikedFoods ?? []);
  const planFoods = useMemo(
    () =>
      (currentPlan?.days ?? []).flatMap((d) => d.meals.flatMap((m) => m.foods.map((f) => f.name))),
    [currentPlan]
  );

  // Meals a day: the ideal for today's targets unless the user picked another number.
  const india = { india: localeInfo.isIndianRegion };
  const idealMeals = idealMealsPerDay(profile.targets.calories, currentData?.goal, india);
  const [mealsPerDay, setMealsPerDay] = useState<MealsPerDay>(() =>
    resolveMealsPerDay(currentData?.mealsPerDay, profile.targets.calories, currentData?.goal, india)
  );
  const mealsOptions: SelectOption[] = MEALS_PER_DAY_OPTIONS.map((n) => ({
    name: String(n),
    label:
      n === idealMeals
        ? `${t("planGen.mealsCount", { count: n })} · ${t("planGen.recommended")}`
        : t("planGen.mealsCount", { count: n }),
    description: t(`planGen.meals${n}Desc`),
    Icon: n === 2 ? MoonStarIcon : n === 3 ? UtensilsIcon : n === 4 ? CoffeeIcon : SunIcon,
  }));
  const [appliances, setAppliances] = useState<KitchenAppliance[]>(
    () => currentData?.kitchenAppliances ?? DEFAULT_KITCHEN_APPLIANCES
  );
  const [pantryStaples, setPantryStaples] = useState<PantryStaple[]>(
    () => currentData?.pantryStaples ?? []
  );
  const [cooking, setCooking] = useState<CookingSettings>(() => ({
    cookingMinutes: currentData?.cookingMinutes ?? {},
    mealCooks: currentData?.mealCooks ?? {},
    leftovers: currentData?.leftovers ?? false,
  }));
  const cookingProfile = {
    cookingMinutes: cooking.cookingMinutes,
    mealCooks: cooking.mealCooks,
    leftovers: cooking.leftovers,
  };

  const budgetOptions = getBudgetOptions(currentData?.country, dietaryPreference);
  // A saved custom budget ("₹5000") comes back as typed text, not a tier.
  const savedBudget = currentData?.monthlyBudget ?? "moderate";
  const isSavedTier = budgetOptions.some((o) => o.name === savedBudget);
  const [budgetTier, setBudgetTier] = useState<string>(isSavedTier ? savedBudget : "moderate");
  const initialCustomBudget = isSavedTier ? "" : savedBudget.replace(/[^\d.]/g, "");
  const customBudgetRef = useRef(initialCustomBudget);
  const [budgetSeed, setBudgetSeed] = useState<{ key: number; text: string }>({
    key: 0,
    text: initialCustomBudget,
  });
  const [customBudgetState, setCustomBudgetState] = useState(initialCustomBudget);
  const deferredBudgetText = useDeferredValue(customBudgetState);
  const [cityTier, setCityTier] = useState<CityTier>(() => currentData?.cityTier ?? "tier2");
  const staplePricesRef = useRef<Partial<Record<PricedStaple, string>>>((() => {
    const saved = currentData?.staplePrices;
    if (!saved) return {};
    const out: Partial<Record<PricedStaple, string>> = {};
    for (const k of PRICED_STAPLES) if (saved[k] !== undefined) out[k] = String(saved[k]);
    return out;
  })());
  const [weekendBanking, setWeekendBanking] = useState<boolean>(() => currentData?.weekendBanking === true);
  const [ramzanMode, setRamzanMode] = useState<boolean>(() => currentData?.ramzanMode === true);
  const [customProteinG, setCustomProteinG] = useState<number | null>(null);
  const constraintNoteRef = useRef("");
  const [constraintStatus, setConstraintStatus] = useState<string | null>(null);
  const [applyingConstraints, setApplyingConstraints] = useState(false);
  const parsedStaplePrices = (): StaplePrices | undefined => {
    const out: StaplePrices = {};
    for (const k of PRICED_STAPLES) {
      const n = Number(staplePricesRef.current[k]?.trim());
      if (Number.isFinite(n) && n > 0) out[k] = n;
    }
    return Object.keys(out).length > 0 ? out : undefined;
  };

  const currentTargets = useMemo(
    () => getAdaptationStepUpdate({ profile })?.targets ?? profile.targets,
    [profile]
  );

  const effectiveTargetMacros = useMemo(() => {
    const base = {
      protein: currentTargets.protein,
      fat: currentTargets.fat,
      carbs: currentTargets.carbs,
    };
    if (customProteinG === null || customProteinG === base.protein) return base;
    const proteinDeltaKcal = (base.protein - customProteinG) * 4;
    return {
      protein: customProteinG,
      fat: base.fat,
      carbs: Math.max(0, Math.round(base.carbs + proteinDeltaKcal / 4)),
    };
  }, [currentTargets, customProteinG]);

  const effectiveMonthlyBudget =
    deferredBudgetText.trim().length > 0
      ? `${localeInfo.currencySymbol}${deferredBudgetText.trim()}`
      : budgetTier;

  const feasibility = useMemo(() => {
    if (step !== BUDGET_STEP) {
      return { feasible: true, dailyBudget: undefined, minimumDailyBudget: 0, reason: "", achievableProteinAtBudgetG: effectiveTargetMacros.protein };
    }
    const activeAllergens = selectedAllergies.filter((a) => a !== "none");
    const extraAllergens = customAllergyRef.current.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
    const sp = (() => {
      const out: StaplePrices = {};
      for (const k of PRICED_STAPLES) {
        const n = Number(staplePricesRef.current[k]?.trim());
        if (Number.isFinite(n) && n > 0) out[k] = n;
      }
      return Object.keys(out).length > 0 ? out : undefined;
    })();
    return checkMealPlanFeasibility({
      locale: {
        countryCode: localeInfo.countryCode,
        currencySymbol: localeInfo.currencySymbol,
        isIndianRegion: localeInfo.isIndianRegion,
      },
      dietaryPreference,
      culinaryPreference,
      allergies: Array.from(new Set([...activeAllergens, ...extraAllergens])),
      monthlyBudget: effectiveMonthlyBudget,
      mealsPerDay,
      avoidFoods: dislikedFoods,
      targetCalories: profile.targets.calories,
      targetMacros: effectiveTargetMacros,
      profile: currentData
        ? {
            ...currentData,
            kitchenAppliances: appliances,
            indianRegion,
            ...(livesInIndia ? { cityTier, staplePrices: sp } : {}),
          }
        : undefined,
    });
  }, [
    step,
    localeInfo,
    dietaryPreference,
    culinaryPreference,
    selectedAllergies,
    effectiveMonthlyBudget,
    mealsPerDay,
    dislikedFoods,
    profile.targets.calories,
    effectiveTargetMacros,
    currentData,
    appliances,
    indianRegion,
    livesInIndia,
    cityTier,
  ]);

  const applyConstraintNote = async () => {
    const trimmed = constraintNoteRef.current.trim();
    if (!trimmed || applyingConstraints) return;
    setApplyingConstraints(true);
    try {
      let parsed = parsePlanConstraintNote(trimmed, localeInfo.isIndianRegion);
      if (canUseAiBatchPrep(getSubscriptionStatus())) {
        try {
          parsed = await parsePlanConstraints({ note: trimmed, isIndianRegion: localeInfo.isIndianRegion });
        } catch {
          // Offline / server down: keep deterministic parsed note.
        }
      }
      if (parsed.avoidFoods.length > 0) {
        setDislikedFoods((prev) => Array.from(new Set([...prev, ...parsed.avoidFoods])));
      }
      if (parsed.kitchenAppliances?.length) {
        setAppliances(parsed.kitchenAppliances);
      }
      if (parsed.meatFreeWeekdays?.length) {
        const meatFree = new Set(parsed.meatFreeWeekdays);
        setMeatDays((prev) => {
          const base = prev ?? [0, 1, 2, 3, 4, 5, 6];
          return base.filter((d) => !meatFree.has(d));
        });
      }
      setConstraintStatus(t("planGen.constraintsApplied", { summary: parsed.summary }));
    } finally {
      setApplyingConstraints(false);
    }
  };

  // Generation state
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationError, setGenerationError] = useState<string | null>(null);
  const [currentStageIdx, setCurrentStageIdx] = useState(0);
  const [completedChecklistCount, setCompletedChecklistCount] = useState(0);

  const generationStages = useMemo(
    () => [
      t("planGen.stage.macros"),
      t("planGen.stage.diet", { name: getDietaryPreferenceLabel(dietaryPreference, currentData?.country) }),
      // The region picked, as the summary names it, not "Auto-Detect (…)".
      t("planGen.stage.cuisine", {
        name:
          (showRegion && region !== "all" ? getRegionOptions(dietaryPreference).find((o) => o.name === region)?.label : undefined) ??
          getCulinaryMeta(culinaryPreference, currentData?.country).label,
      }),
      t("planGen.stage.allergens"),
      t("planGen.stage.budget", { currency: localeInfo.currencySymbol }),
      t("planGen.stage.ready"),
    ],
    [dietaryPreference, culinaryPreference, currentData?.country, localeInfo.currencySymbol, t, showRegion, region]
  );

  // A meat-free diet is the step's only question, so picking it moves on, as
  // onboarding's single-choice steps do. A diet with meat stays for its days.
  const advanceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancelAdvance = () => {
    if (advanceTimer.current) clearTimeout(advanceTimer.current);
    advanceTimer.current = null;
  };
  useEffect(() => cancelAdvance, []);
  const handleSelectDiet = (name: string) => {
    setDietaryPreference(name as DietaryPreference);
    cancelAdvance();
    if (dietIncludesMeat(name as DietaryPreference)) return;
    advanceTimer.current = setTimeout(() => {
      advanceTimer.current = null;
      handleNextRef.current();
    }, ADVANCE_DELAY_MS);
  };

  const handleSelectCulinary = (name: string) => {
    setCulinaryPreference(name as CulinaryPreference);
  };

  const handleSelectAllergy = (name: string) => {
    if (name === "none") {
      setSelectedAllergies(["none"]);
      return;
    }

    setSelectedAllergies((prev) => {
      const withoutNone = prev.filter((item) => item !== "none");
      if (withoutNone.includes(name)) {
        const next = withoutNone.filter((item) => item !== name);
        return next.length > 0 ? next : ["none"];
      }
      return [...withoutNone, name];
    });
  };

  // A typed budget wins over the tiers, so a tier is shown as picked only
  // while nothing is typed; picking one clears what was typed.
  const hasCustomBudget = customBudgetState.trim().length > 0;
  const setProgrammaticBudget = (next: string) => {
    customBudgetRef.current = next;
    setBudgetSeed((prev) => ({ key: prev.key + 1, text: next }));
    setCustomBudgetState(next);
  };
  const handleSelectBudget = (name: string) => {
    setBudgetTier(name);
    setProgrammaticBudget("");
  };

  const handleStartGeneration = () => {
    setGenerationError(null);
    setIsGenerating(true);

    const activeAllergens = selectedAllergies.filter((a) => a !== "none");
    const extraAllergens = customAllergyRef.current
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    const allAllergies = Array.from(new Set([...activeAllergens, ...extraAllergens]));
    const allDislikes = Array.from(new Set(dislikedFoods));
    // A regenerate asks for a different plan than the one it replaces.
    const variant = currentPlan ? (currentPlan.generator?.variant ?? 0) + 1 : undefined;

    let current = 0;
    const interval = setInterval(() => {
      current += 1;
      if (current < stageChecklist.length) {
        setCurrentStageIdx(current);
        setCompletedChecklistCount(current);
      } else {
        clearInterval(interval);
        setCurrentStageIdx(stageChecklist.length);
        setCompletedChecklistCount(stageChecklist.length);

        void (async () => {
          const startedAt = Date.now();
          track("meal_plan_generation_started");
          try {
            const finalMonthlyBudget =
              customBudgetRef.current.trim().length > 0
                ? `${localeInfo.currencySymbol}${customBudgetRef.current.trim()}`
                : budgetTier;

            const plan = await generatePersonalizedMealPlan({
              dietaryPreference,
              culinaryPreference,
              allergies: allAllergies,
              monthlyBudget: finalMonthlyBudget,
              mealsPerDay,
              variant,
              weekendBanking,
              ramzanMode,
              avoidFoods: allDislikes.length > 0 ? allDislikes : undefined,
              targetCalories: profile.targets.calories,
              targetMacros: effectiveTargetMacros,
              profile: currentData
                ? {
                    ...currentData,
                    meatDays,
                    kitchenAppliances: appliances,
                    indianRegion,
                    pantryStaples: pantryStaples.length > 0 ? pantryStaples : undefined,
                    weekendBanking,
                    ramzanMode,
                    ...(livesInIndia ? { cityTier, staplePrices: parsedStaplePrices() } : {}),
                    ...cookingProfile,
                  }
                : undefined,
            });

            saveActiveMealPlan(plan);
            haptic.success();
            track("meal_plan_generated", { duration_ms: Date.now() - startedAt, meal_count: plan.days[0]?.meals.length ?? 0 });

            if (currentData && !currentData.travel?.active) {
              updateProfileData({
                ...currentData,
                dietaryPreference,
                culinaryPreference,
                allergies: allAllergies,
                monthlyBudget: finalMonthlyBudget,
                meatDays,
                dislikedFoods: allDislikes,
                // The ideal is left unset, so it follows the targets as they change.
                mealsPerDay: mealsPerDay === idealMeals ? undefined : mealsPerDay,
                kitchenAppliances: appliances,
                indianRegion,
                pantryStaples: pantryStaples.length > 0 ? pantryStaples : undefined,
                weekendBanking,
                ramzanMode,
                ...(livesInIndia ? { cityTier, staplePrices: parsedStaplePrices() } : {}),
                ...cookingProfile,
              });
            }

            setTimeout(() => {
              router.replace("/app/(tabs)/diet" as Href);
            }, 500);
          } catch (error) {
            logError("Meal plan generation failed", error);
            track("meal_plan_generation_failed", { duration_ms: Date.now() - startedAt });
            setIsGenerating(false);
            setGenerationError(t("dietPlan.generateFailed"));
          }
        })();
      }
    }, 450);
  };

  const handleNext = () => {
    if (step === SUMMARY || (step === LAST_STEP && !fromSummary)) {
      handleStartGeneration();
      return;
    }
    if (fromSummary) {
      setSummaryVersion((v) => v + 1);
      backToSummary(1);
      return;
    }

    transitionDirection.value = 1;
    setStep((prev) => prev + 1);
  };

  const handleBack = () => {
    cancelAdvance();
    if (fromSummary) {
      setSummaryVersion((v) => v + 1);
      backToSummary(-1);
      return;
    }
    if (step === 0 || step === SUMMARY) {
      if (router.canGoBack()) {
        router.back();
      } else {
        router.replace("/app/(tabs)" as Href);
      }
      return;
    }

    transitionDirection.value = -1;
    setStep((prev) => prev - 1);
  };

  // The diet pick's auto-advance runs later, so it reads the latest handleNext.
  const handleNextRef = useRef(handleNext);
  handleNextRef.current = handleNext;

  // Android Back goes to the previous step, not out of the wizard to Today.
  const handleBackRef = useRef(handleBack);
  handleBackRef.current = handleBack;
  useEffect(() => {
    if (isGenerating) return;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      handleBackRef.current();
      return true;
    });
    return () => {
      subscription.remove();
    };
  }, [isGenerating]);

  const enteringAnimation = (values: EntryAnimationsValues): LayoutAnimation => {
    "worklet";
    return {
      initialValues: {
        originX:
          values.targetOriginX + values.windowWidth * transitionDirection.value,
      },
      animations: { originX: withTiming(values.targetOriginX) },
    };
  };

  const exitingAnimation = (values: ExitAnimationsValues): LayoutAnimation => {
    "worklet";
    return {
      initialValues: { originX: values.currentOriginX },
      animations: {
        originX: withTiming(
          values.currentOriginX +
            values.windowWidth * transitionDirection.value * -1
        ),
      },
    };
  };

  void summaryVersion;
  const typedAllergies = customAllergyRef.current.split(",").map((a) => a.trim()).filter(Boolean);
  const allergyNames = [
    ...getAllergyOptions(dietaryPreference, currentData?.country)
      .filter((o) => o.name !== "none" && selectedAllergies.includes(o.name))
      .map((o) => o.label),
    ...typedAllergies,
  ];
  const dislikeCount = new Set(dislikedFoods).size;
  const regionLabel = getRegionOptions(dietaryPreference).find((o) => o.name === region)?.label;
  // "30 min on weekdays · lunch: mess" — or "No time limit".
  const cookingSummary = [
    cooking.cookingMinutes.weekday
      ? t("planGen.summary.weekdayMinutes", { count: cooking.cookingMinutes.weekday })
      : t("planGen.minutesAny"),
    ...Object.entries(cooking.mealCooks).map(([meal, cook]) => `${t(`mealType.${meal}`)}: ${t(`mealCook.${cook}`)}`),
  ].join(" · ");
  const summaryRows = [
    { step: 0, title: t("planGen.summary.diet"), value: getDietaryPreferenceLabel(dietaryPreference, currentData?.country) },
    {
      step: 1,
      title: t("planGen.summary.cuisine"),
      value:
        showRegion && region !== "all" && regionLabel
          ? regionLabel
          : getCulinaryMeta(culinaryPreference, currentData?.country).label,
    },
    {
      step: 2,
      title: t("planGen.summary.allergies"),
      value: allergyNames.length > 0 ? allergyNames.join(", ") : t("dietPlan.none"),
    },
    {
      step: 3,
      title: t("planGen.summary.dislikes"),
      value: dislikeCount > 0 ? t("planGen.summary.foodCount", { count: dislikeCount }) : t("dietPlan.none"),
    },
    {
      step: 4,
      title: t("planGen.summary.kitchen"),
      value:
        showRegion && pantryStaples.length > 0
          ? `${t("planGen.mealsCount", { count: mealsPerDay })} · ${t("planGen.pantrySelected", { count: pantryStaples.length })}`
          : t("planGen.mealsCount", { count: mealsPerDay }),
    },
    { step: COOKING_STEP, title: t("planGen.summary.cooking"), value: cookingSummary },
    {
      step: BUDGET_STEP,
      title: t("planGen.summary.budget"),
      value: hasCustomBudget
        ? `${localeInfo.currencySymbol}${customBudgetRef.current.trim()} / mo`
        : getBudgetLabel(budgetTier, currentData?.country),
    },
  ];

  if (isGenerating) {
    return (
      <DietGenerating
        stage={generationStages[currentStageIdx] ?? ""}
        checklist={stageChecklist}
        completed={completedChecklistCount}
      />
    );
  }

  return (
    <OnboardingSectionLayout
      onNext={handleNext}
      isNextDisabled={step === 0 && pickedDiet === undefined}
      nextButtonText={
        step === SUMMARY || (step === LAST_STEP && !fromSummary)
          ? t("planGen.generate")
          : fromSummary
            ? t("common.done")
            : t("common.next")
      }
    >
      <Animated.View
        key={`mealplan-step-${step}`}
        style={{ flex: 1 }}
        entering={enteringAnimation}
        exiting={exitingAnimation}
      >
        <OnboardingStepLayout
          sectionName={t("addMenu.mealPlan")}
          numSteps={STEP_COUNT}
          currentStep={step === SUMMARY ? LAST_STEP : step}
          showHeader={true}
          scrollView={true}
          keyboardShouldPersistTaps="handled"
          onBack={handleBack}
        >
          {generationError ? (
            <ErrorBanner
              message={generationError}
              actionLabel={t("dietPlan.tryAgain")}
              onAction={handleStartGeneration}
              onDismiss={() => {
                setGenerationError(null);
              }}
              style={styles.errorBanner}
            />
          ) : null}
          {step === SUMMARY && (
            <OnboardingStep title={t("planGen.summary.title")} description={t("planGen.summary.desc")}>
              <ListSection>
                {summaryRows.map((row) => (
                  <ListRow
                    key={row.step}
                    title={row.title}
                    subtitle={row.value}
                    onPress={() => {
                      openStep(row.step);
                    }}
                  />
                ))}
              </ListSection>
            </OnboardingStep>
          )}

          {/* STEP 0: Dietary & Religious Guidelines */}
          {step === 0 && (
            <OnboardingStep
              title={t("planGen.dietTitle")}
              description={t("planGen.dietDesc")}
            >
              <Select
                options={getDietaryOptions(currentData?.country)}
                selectedOptions={pickedDiet ? [pickedDiet] : []}
                onSelectOption={handleSelectDiet}
              />
              {dietIncludesMeat(dietaryPreference) ? (
                <MeatDaysPicker value={meatDays} onChange={setMeatDays} />
              ) : null}
            </OnboardingStep>
          )}

          {/* STEP 1: Regional Culinary Preference. In India, the part of
              India is the question; other cuisines sit behind a button, and
              the regions stay put when one is picked, so nothing jumps. */}
          {step === 1 && livesInIndia && (
            <OnboardingStep title={t("planGen.regionTitle")} description={t("planGen.regionDesc")}>
              <Select
                options={getRegionOptions(dietaryPreference)}
                selectedOptions={showRegion ? [region] : []}
                onSelectOption={(name) => {
                  setRegion(name as RegionChoice);
                  setCulinaryPreference("auto");
                }}
              />
              <View style={styles.customAllergyWrapper}>
                <Button
                  variant="secondary"
                  size="md"
                  onPress={() => {
                    setShowOtherCuisines((open) => !open);
                  }}
                >
                  {t(showOtherCuisines ? "planGen.hideOtherCuisines" : "planGen.otherCuisines")}
                </Button>
                {showOtherCuisines ? (
                  <Select
                    options={getOtherCuisineOptions(currentData?.country, dietaryPreference)}
                    selectedOptions={showRegion ? [] : [culinaryPreference]}
                    onSelectOption={handleSelectCulinary}
                  />
                ) : null}
              </View>
            </OnboardingStep>
          )}
          {step === 1 && !livesInIndia && (
            <OnboardingStep
              title={t("planGen.cuisineTitle")}
              description={t("planGen.cuisineDesc")}
            >
              <Select
                options={culinaryOptions}
                selectedOptions={[culinaryPreference]}
                onSelectOption={handleSelectCulinary}
              />
              {/* Indian food picked from abroad: which part of India. */}
              {showRegion ? (
                <View style={[styles.regionWrapper, styles.sectionGap]}>
                  <Text variant="subhead" weight="600" style={styles.customAllergyLabel}>
                    {t("planGen.regionTitle")}
                  </Text>
                  <Select
                    options={getRegionOptions(dietaryPreference)}
                    selectedOptions={[region]}
                    onSelectOption={(name) => {
                      setRegion(name as RegionChoice);
                    }}
                  />
                </View>
              ) : null}
            </OnboardingStep>
          )}

          {/* STEP 2: Food Allergies & Intolerances */}
          {step === 2 && (
            <OnboardingStep
              title={t("allergy.title")}
              description={t("planGen.allergyDesc")}
            >
              <Select
                options={getAllergyOptions(dietaryPreference, currentData?.country)}
                selectedOptions={selectedAllergies}
                multiple
                onSelectOption={handleSelectAllergy}
              />
              <View style={styles.customAllergyWrapper}>
                <Text variant="subhead" weight="600" style={styles.customAllergyLabel}>
                  {t("planGen.otherAllergies")}
                </Text>
                <TextInput
                  defaultValue={customAllergyRef.current}
                  onChangeText={(txt) => {
                    customAllergyRef.current = txt;
                  }}
                  placeholder={t("planGen.otherAllergiesHint")}
                  containerStyle={{ width: "100%" }}
                />
              </View>
            </OnboardingStep>
          )}

          {/* STEP 3: Foods to leave out */}
          {step === 3 && (
            <OnboardingStep
              title={t("planGen.dislikeTitle")}
              description={t(currentPlan ? "planGen.dislikeDescRegenerate" : "planGen.dislikeDesc")}
            >
              <FoodDislikePicker
                diet={dietaryPreference}
                culinary={culinaryPreference}
                country={currentData?.country}
                planFoods={planFoods}
                selected={dislikedFoods}
                onChange={setDislikedFoods}
              />
            </OnboardingStep>
          )}

          {/* STEP 4: Meals a day and kitchen appliances */}
          {step === 4 && (
            <OnboardingStep title={t("planGen.kitchenTitle")} description={t("planGen.kitchenDesc")}>
              <Select
                options={mealsOptions}
                selectedOptions={[String(mealsPerDay)]}
                onSelectOption={(name) => {
                  setMealsPerDay(Number(name) as MealsPerDay);
                }}
                animated
                animationDelay={100}
              />
              <View style={styles.customAllergyWrapper}>
                <Text variant="subhead" weight="600" style={styles.customAllergyLabel}>
                  {t("planGen.appliancesTitle")}
                </Text>
                <AppliancePicker value={appliances} onChange={setAppliances} />
              </View>
              {showRegion ? (
                <View style={styles.customAllergyWrapper}>
                  <PantryPicker value={pantryStaples} onChange={setPantryStaples} />
                </View>
              ) : null}
            </OnboardingStep>
          )}

          {/* STEP 5: Time and cooking: minutes per meal, who cooks, leftovers */}
          {step === COOKING_STEP && (
            <OnboardingStep title={t("planGen.cookingTitle")} description={t("planGen.cookingDesc")}>
              <CookingPicker value={cooking} onChange={setCooking} hasFridge={appliances.includes("fridge")} />
              <ListSection style={styles.sectionGap}>
                <ListRow
                  title={t("planGen.weekendBankingTitle")}
                  subtitle={t("planGen.weekendBankingDesc")}
                  trailing={
                    <Switch
                      value={weekendBanking}
                      onValueChange={setWeekendBanking}
                      accessibilityLabel={t("planGen.weekendBankingTitle")}
                    />
                  }
                />
                <ListRow
                  title={t("planGen.ramzanTitle")}
                  subtitle={t("planGen.ramzanDesc")}
                  trailing={
                    <Switch
                      value={ramzanMode}
                      onValueChange={setRamzanMode}
                      accessibilityLabel={t("planGen.ramzanTitle")}
                    />
                  }
                />
              </ListSection>
              <View style={styles.customAllergyWrapper}>
                <Text variant="subhead" weight="600" style={styles.customAllergyLabel}>
                  {t("planGen.constraintsLabel")}
                </Text>
                <TextInput
                  defaultValue={constraintNoteRef.current}
                  onChangeText={(txt) => {
                    constraintNoteRef.current = txt;
                  }}
                  placeholder={t("planGen.constraintsHint")}
                  containerStyle={{ width: "100%" }}
                />
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={applyingConstraints}
                  onPress={() => void applyConstraintNote()}
                >
                  {applyingConstraints ? t("planGen.applying") : t("planGen.constraintsApply")}
                </Button>
                {constraintStatus ? (
                  <Text variant="caption" tone="textSecondary">
                    {constraintStatus}
                  </Text>
                ) : null}
              </View>
            </OnboardingStep>
          )}

          {/* STEP 6: Monthly Grocery Budget */}
          {step === BUDGET_STEP && (
            <OnboardingStep
              title={t("budgetTier.title")}
              description={t("planGen.budgetDesc")}
            >
              {!feasibility.feasible && feasibility.dailyBudget !== undefined ? (
                <Surface style={styles.tradeoffCard}>
                  <Text variant="headline">{t("planGen.tradeoffTitle")}</Text>
                  <Text variant="subhead" tone="textSecondary">
                    {feasibility.reason}
                  </Text>
                  <View style={styles.tradeoffSteps}>
                    {(() => {
                      const baseBudget = feasibility.dailyBudget ?? feasibility.minimumDailyBudget;
                      return [0, 0.33, 0.67, 1].map((ratio) => {
                        const steppedDaily = Math.round(
                          baseBudget + (feasibility.minimumDailyBudget - baseBudget) * ratio
                        );
                      const monthly = steppedDaily * 30;
                      const active = customBudgetState.trim() === String(monthly);
                      return (
                        <Button
                          key={ratio}
                          size="sm"
                          variant={active ? "primary" : "secondary"}
                          onPress={() => {
                            setProgrammaticBudget(String(monthly));
                          }}
                        >
                          {`${localeInfo.currencySymbol}${monthly.toLocaleString()}`}
                        </Button>
                      );
                    });
                    })()}
                  </View>
                  <View style={styles.tradeoffActions}>
                    <Button
                      size="sm"
                      variant="outline"
                      onPress={() => {
                        setProgrammaticBudget(String(feasibility.minimumDailyBudget * 30));
                      }}
                    >
                      {t("planGen.tradeoffRaiseBudget", {
                        amount: `${localeInfo.currencySymbol}${(feasibility.minimumDailyBudget * 30).toLocaleString()}`,
                      })}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onPress={() => {
                        setCustomProteinG(feasibility.achievableProteinAtBudgetG);
                      }}
                    >
                      {t("planGen.tradeoffLowerProtein", { grams: feasibility.achievableProteinAtBudgetG })}
                    </Button>
                  </View>
                </Surface>
              ) : null}
              <Select
                options={budgetOptions}
                selectedOptions={hasCustomBudget ? [] : [budgetTier]}
                onSelectOption={handleSelectBudget}
              />
              <View style={styles.customAllergyWrapper}>
                <Text variant="subhead" weight="600" style={styles.customAllergyLabel}>
                  {t("planGen.customBudget")}
                </Text>
                <TextInput
                  key={`custom-budget-${budgetSeed.key}`}
                  defaultValue={budgetSeed.text}
                  onChangeText={(txt) => {
                    customBudgetRef.current = txt;
                    startTransition(() => {
                      setCustomBudgetState(txt);
                    });
                  }}
                  placeholder={t("planGen.budgetHint", { value: `${localeInfo.currencySymbol}${localeInfo.isIndianRegion ? "5000" : "250"}` })}
                  keyboardType="numeric"
                  returnKeyType="go"
                  onSubmitEditing={handleStartGeneration}
                  containerStyle={{ width: "100%" }}
                />
              </View>
              {livesInIndia ? (
                <>
                  <View style={styles.customAllergyWrapper}>
                    <Text variant="subhead" weight="600" style={styles.customAllergyLabel}>
                      {t("planGen.cityTierLabel")}
                    </Text>
                    <Select
                      options={[
                        { name: "tier1", label: t("planGen.cityTier1"), description: t("planGen.cityTier1Hint"), Icon: Building2Icon },
                        { name: "tier2", label: t("planGen.cityTier2"), description: t("planGen.cityTier2Hint"), Icon: MapPinIcon },
                      ]}
                      selectedOptions={[cityTier]}
                      onSelectOption={(v) => {
                        setCityTier(v as CityTier);
                      }}
                    />
                  </View>
                  <View style={styles.customAllergyWrapper}>
                    <Text variant="subhead" weight="600" style={styles.customAllergyLabel}>
                      {t("planGen.staplePricesLabel")}
                    </Text>
                    {PRICED_STAPLES.map((staple) => (
                      <TextInput
                        key={staple}
                        label={t(`planGen.staplePrice_${staple}`)}
                        defaultValue={staplePricesRef.current[staple] ?? ""}
                        onChangeText={(txt) => {
                          staplePricesRef.current[staple] = txt;
                        }}
                        keyboardType="numeric"
                        placeholder={staple === "milk" ? "65" : staple === "eggs" ? "90" : staple === "paneer" ? "450" : staple === "chicken" ? "280" : "2200"}
                        containerStyle={{ width: "100%" }}
                      />
                    ))}
                  </View>
                </>
              ) : null}
            </OnboardingStep>
          )}
        </OnboardingStepLayout>
      </Animated.View>
    </OnboardingSectionLayout>
  );
}

const makeStyles = () =>
  StyleSheet.create({
    customAllergyWrapper: {
      marginTop: space.xl,
      gap: space.sm,
      paddingBottom: space.xl,
    },
    customAllergyLabel: {
      color: getColor("textSecondary"),
    },
    regionWrapper: {
      gap: space.sm,
      marginBottom: space.sm,
    },
    sectionGap: {
      marginTop: space.lg,
    },
    tradeoffCard: {
      marginBottom: space.lg,
      gap: space.sm,
    },
    tradeoffSteps: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: space.xs,
    },
    tradeoffActions: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: space.sm,
    },
    errorBanner: {
      marginBottom: space.md,
    },
  });

import React, { startTransition, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, Switch, View } from "react-native";
import { useRouter } from "expo-router";
import Animated from "react-native-reanimated";

import {
  getAllergyOptions,
  getBudgetOptions,
  getDietaryOptions,
  getRegionOptions,
  MEAL_COOK_LABELS,
  MEAL_TYPE_LABELS,
  type RegionChoice,
} from "@/components/mealPlan/planOptions";
import { continuousCurve, radius, space } from "@/lib/ui/tokens";
import OnboardingSectionLayout from "@/components/onboarding/OnboardingSectionLayout";
import OnboardingStepLayout from "@/components/onboarding/OnboardingStepLayout";
import OnboardingStep from "@/components/onboarding/OnboardingStep";
import Button from "@/components/ui/Button";
import Select from "@/components/ui/Select";
import Surface from "@/components/ui/Surface";
import TextInput from "@/components/ui/TextInput";
import Text from "@/components/ui/Text";
import { useMealPlan, useProfile } from "@/lib/db/hooks";
import { updateProfileData } from "@/lib/db/repositories/profileRepository";
import { saveActiveMealPlan } from "@/lib/db/repositories/mealPlanRepository";
import { dietIncludesMeat, generatePersonalizedMealPlan } from "@/lib/mealPlan/generateMealPlan";
import type { MealFeasibilityResult, MealPlanRequest } from "@/shared/api";
import { checkMealPlanFeasibility, parsePlanConstraints, readCachedMealPlanFeasibility } from "@/lib/api/client";
import { handleAuthRequiredError } from "@/lib/auth/authModalBus";
import { parsePlanConstraintNote } from "@/shared/planning";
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
import { DAYS_PER_MONTH } from "@/shared/math";
import {
  idealMealsPerDay,
  MEALS_PER_DAY_OPTIONS,
  resolveMealsPerDay,
  type MealsPerDay,
} from "@/shared/plans/idealMealsPerDay";
import type { CulinaryPreference, DietaryPreference } from "@/shared/plans";
import {
  getBudgetLabel,
  getCulinaryMeta,
  getDietaryPreferenceLabel,
} from "@/lib/mealPlan/labels";
import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import { getUserLocaleInfo } from "@/lib/units/localization";
import { haptic } from "@/lib/ui/haptics";
import { trackEvent } from "@/lib/analytics";
import { runPlanGeneration } from "@/lib/plans/planGeneration";
import { usePlanWizard, WIZARD_SUMMARY_STEP } from "@/lib/plans/usePlanWizard";
import useColors from "@/lib/ui/useColors";

/**
 * Steps: diet, cuisine, allergies, foods to leave out, kitchen (meals a day
 * and appliances), time and cooking (minutes, who cooks, leftovers), budget.
 */
const STEP_COUNT = 7;
const COOKING_STEP = 5;
const BUDGET_STEP = 6;
const LAST_STEP = STEP_COUNT - 1;
const SUMMARY = WIZARD_SUMMARY_STEP;

const MEALS_DESC: Record<number, string> = {
  2: "Sehri before dawn and iftar at sunset, for Ramzan or a fast",
  3: "Breakfast, lunch and dinner",
  4: "Breakfast, lunch, dinner and an evening snack",
  5: "Breakfast, mid-morning snack, lunch, evening snack and dinner",
};

const STAPLE_PRICE_LABELS: Record<string, string> = {
  milk: "Milk (₹/L)",
  eggs: "Eggs (₹/doz)",
  paneer: "Paneer (₹/kg)",
  chicken: "Chicken (₹/kg)",
  whey: "Whey (₹/kg)",
};

function parseStaplePrices(
  raw: Partial<Record<PricedStaple, string>>
): StaplePrices | undefined {
  const out: StaplePrices = {};
  for (const k of PRICED_STAPLES) {
    const n = Number(raw[k]?.trim());
    if (Number.isFinite(n) && n > 0) out[k] = n;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

export default function GenerateMealPlanScreen() {
  const { color } = useColors();
  const styles = useMemo(() => makeStyles(color), [color]);
  const router = useRouter();
  const profile = useProfile();
  const currentData = profile.data;
  /** The plan being replaced, when this is a regenerate. */
  const currentPlan = useMealPlan();

  const localeInfo = useMemo(() => getUserLocaleInfo(), []);

  const {
    step,
    fromSummary,
    openStep,
    handleNext,
    handleBack,
    pickThenAdvance,
    cancelAdvance,
    enteringAnimation,
    exitingAnimation,
  } = usePlanWizard({
    startOnSummary: Boolean(currentPlan && currentData?.dietaryPreference),
    lastStep: LAST_STEP,
    fallbackHref: "/app/(tabs)",
    onFinish: () => {
      handleStartGeneration();
    },
  });

  const [pickedDiet, setDietaryPreference] = useState<DietaryPreference | undefined>(
    currentData?.dietaryPreference,
  );
  const dietaryPreference: DietaryPreference = pickedDiet ?? "none";

  const [meatDays, setMeatDays] = useState<number[] | undefined>(currentData?.meatDays);

  const culinaryPreference: CulinaryPreference = "indian";

  const [region, setRegion] = useState<RegionChoice>(currentData?.indianRegion ?? "all");
  /** The region to save: unset for "all". */
  const indianRegion = region !== "all" ? region : undefined;

  const [selectedAllergies, setSelectedAllergies] = useState<string[]>(() => {
    if (currentData?.allergies && currentData.allergies.length > 0) {
      return currentData.allergies;
    }
    return ["none"];
  });

  const customAllergyRef = useRef("");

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
        ? `${n} meals a day · Recommended`
        : `${n} meals a day`,
    description: MEALS_DESC[n],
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

  const budgetOptions = getBudgetOptions(dietaryPreference);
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

  const currentTargets = profile.targets;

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

  const feasibilityRequest = useMemo<MealPlanRequest | null>(() => {
    if (step !== BUDGET_STEP) return null;
    const activeAllergens = selectedAllergies.filter((a) => a !== "none");
    const extraAllergens = customAllergyRef.current.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
    const sp = parseStaplePrices(staplePricesRef.current);
    return {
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
            cityTier,
            staplePrices: sp,
          }
        : undefined,
    };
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
    cityTier,
  ]);

  const defaultFeasibility = useMemo<MealFeasibilityResult>(
    () => ({
      feasible: true,
      targetProteinG: effectiveTargetMacros.protein,
      achievableProteinAtBudgetG: effectiveTargetMacros.protein,
      minimumDailyBudget: 0,
      dailyBudget: undefined,
      reason: "",
      suggestedActions: [],
    }),
    [effectiveTargetMacros.protein],
  );

  const [feasibility, setFeasibility] = useState<MealFeasibilityResult>(() => {
    const cached = feasibilityRequest ? readCachedMealPlanFeasibility(feasibilityRequest) : null;
    return cached ?? defaultFeasibility;
  });

  useEffect(() => {
    if (!feasibilityRequest) {
      setFeasibility(defaultFeasibility);
      return;
    }
    const cached = readCachedMealPlanFeasibility(feasibilityRequest);
    if (cached) {
      setFeasibility(cached);
      return;
    }
    let active = true;
    const timer = setTimeout(() => {
      void checkMealPlanFeasibility(feasibilityRequest)
        .then((res) => {
          if (active) setFeasibility(res);
        })
        .catch(() => {
          if (active) setFeasibility(defaultFeasibility);
        });
    }, 200);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [defaultFeasibility, feasibilityRequest]);

  const applyConstraintNote = async () => {
    const trimmed = constraintNoteRef.current.trim();
    if (!trimmed || applyingConstraints) return;
    setApplyingConstraints(true);
    try {
      let parsed = parsePlanConstraintNote(trimmed, localeInfo.isIndianRegion);
      const hasDeterministicMatch =
        parsed.avoidFoods.length > 0 ||
        (parsed.meatFreeWeekdays?.length ?? 0) > 0 ||
        (parsed.kitchenAppliances?.length ?? 0) > 0;
      if (!hasDeterministicMatch) {
        try {
          parsed = await parsePlanConstraints({ note: trimmed, isIndianRegion: localeInfo.isIndianRegion });
        } catch (error: unknown) {
          if (handleAuthRequiredError(error, "Sign in to parse custom dietary notes with AI.")) {
            setConstraintStatus("Sign in to parse custom dietary notes with AI.");
            return;
          }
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
      setConstraintStatus(`Applied: ${parsed.summary}`);
    } finally {
      setApplyingConstraints(false);
    }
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

  /**
   * The plan is made in the background: the Diet tab shows its skeleton until
   * it's ready (or an error with a retry), so nobody waits on this screen.
   */
  const handleStartGeneration = () => {
    const activeAllergens = selectedAllergies.filter((a) => a !== "none");
    const extraAllergens = customAllergyRef.current
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    const allAllergies = Array.from(new Set([...activeAllergens, ...extraAllergens]));
    const allDislikes = Array.from(new Set(dislikedFoods));
    // A regenerate asks for a different plan than the one it replaces.
    const variant = currentPlan ? (currentPlan.generator?.variant ?? 0) + 1 : undefined;
    const finalMonthlyBudget =
      customBudgetRef.current.trim().length > 0
        ? `${localeInfo.currencySymbol}${customBudgetRef.current.trim()}`
        : budgetTier;
    const staplePrices = { cityTier, staplePrices: parseStaplePrices(staplePricesRef.current) };
    const settings = {
      meatDays,
      kitchenAppliances: appliances,
      indianRegion,
      pantryStaples: pantryStaples.length > 0 ? pantryStaples : undefined,
      weekendBanking,
      ramzanMode,
      ...staplePrices,
      ...cookingProfile,
    };

    void runPlanGeneration("meal", {
      errorMessage: "Couldn't make your plan. Your answers are saved.",
      generate: () =>
        generatePersonalizedMealPlan({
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
          profile: currentData ? { ...currentData, ...settings } : undefined,
        }),
      save: (plan) => {
        saveActiveMealPlan(plan);
        haptic.success();
        trackEvent("meal_plan_generated", {
          diet: dietaryPreference,
          meals_per_day: mealsPerDay,
          budget_tier: finalMonthlyBudget,
          weekend_banking: weekendBanking,
          ramzan_mode: ramzanMode,
          is_regenerate: Boolean(currentPlan),
        });
      },
    });

    // Saved now, not when the plan lands, so edits made meanwhile aren't overwritten.
    if (currentData && !currentData.travel?.active) {
      updateProfileData({
        ...currentData,
        ...settings,
        dietaryPreference,
        culinaryPreference,
        allergies: allAllergies,
        monthlyBudget: finalMonthlyBudget,
        dislikedFoods: allDislikes,
        // The ideal is left unset, so it follows the targets as they change.
        mealsPerDay: mealsPerDay === idealMeals ? undefined : mealsPerDay,
      });
    }

    router.replace("/app/(tabs)/diet");
  };

  const handleSelectDiet = (name: string) => {
    setDietaryPreference(name as DietaryPreference);
    cancelAdvance();
    if (dietIncludesMeat(name as DietaryPreference)) return;
    pickThenAdvance();
  };

  const typedAllergies = customAllergyRef.current.split(",").map((a) => a.trim()).filter(Boolean);
  const allergyNames = [
    ...getAllergyOptions(dietaryPreference)
      .filter((o) => o.name !== "none" && selectedAllergies.includes(o.name))
      .map((o) => o.label),
    ...typedAllergies,
  ];
  const dislikeCount = new Set(dislikedFoods).size;
  const regionLabel = getRegionOptions(dietaryPreference).find((o) => o.name === region)?.label;
  // "30 min on weekdays · lunch: mess" — or "No time limit".
  const cookingSummary = [
    cooking.cookingMinutes.weekday
      ? `${cooking.cookingMinutes.weekday} min on weekdays`
      : "No limit",
    ...Object.entries(cooking.mealCooks).map(
      ([meal, cook]) => `${MEAL_TYPE_LABELS[meal] ?? meal}: ${MEAL_COOK_LABELS[cook]}`
    ),
  ].join(" · ");
  const summaryRows = [
    { step: 0, title: "Diet", value: getDietaryPreferenceLabel(dietaryPreference) },
    {
      step: 1,
      title: "Cuisine",
      value:
        region !== "all" && regionLabel
          ? regionLabel
          : getCulinaryMeta().label,
    },
    {
      step: 2,
      title: "Allergies",
      value: allergyNames.length > 0 ? allergyNames.join(", ") : "None",
    },
    {
      step: 3,
      title: "Foods to leave out",
      value: dislikeCount > 0 ? dislikeCount === 1 ? `${dislikeCount} food` : `${dislikeCount} foods` : "None",
    },
    {
      step: 4,
      title: "Meals a day",
      value:
        pantryStaples.length > 0
          ? `${mealsPerDay} meals a day · ${pantryStaples.length === 1 ? `${pantryStaples.length} staple stocked` : `${pantryStaples.length} staples stocked`}`
          : `${mealsPerDay} meals a day`,
    },
    { step: COOKING_STEP, title: "Time and cooking", value: cookingSummary },
    {
      step: BUDGET_STEP,
      title: "Monthly budget",
      value: hasCustomBudget
        ? `${localeInfo.currencySymbol}${customBudgetRef.current.trim()} / mo`
        : getBudgetLabel(budgetTier),
    },
  ];

  return (
    <OnboardingSectionLayout
      onNext={handleNext}
      isNextDisabled={step === 0 && pickedDiet === undefined}
      nextButtonText={
        step === SUMMARY || (step === LAST_STEP && !fromSummary)
          ? "Generate plan"
          : fromSummary
            ? "Done"
            : "Next"
      }
    >
      <Animated.View
        key={`mealplan-step-${step}`}
        style={{ flex: 1 }}
        entering={enteringAnimation}
        exiting={exitingAnimation}
      >
        <OnboardingStepLayout
          numSteps={STEP_COUNT}
          currentStep={step === SUMMARY ? LAST_STEP : step}
          showHeader={true}
          scrollView={true}
          keyboardShouldPersistTaps="handled"
          onBack={handleBack}
        >
          {step === SUMMARY && (
            <OnboardingStep title="Your plan settings" description="Tap anything to change it, or make a new plan with the same settings.">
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
              title="What's your dietary preference?"
              description="What do you eat? Your plan will only have foods that fit."
            >
              <Select
                options={getDietaryOptions()}
                selectedOptions={pickedDiet ? [pickedDiet] : []}
                onSelectOption={handleSelectDiet}
              />
              {dietIncludesMeat(dietaryPreference) ? (
                <MeatDaysPicker value={meatDays} onChange={setMeatDays} />
              ) : null}
            </OnboardingStep>
          )}

          {/* STEP 1: Indian Regional Culinary Preference */}
          {step === 1 && (
            <OnboardingStep title="Which part of India is your food from?" description="We'll pick dishes and staples from there.">
              <Select
                options={getRegionOptions(dietaryPreference)}
                selectedOptions={[region]}
                onSelectOption={(name) => {
                  setRegion(name as RegionChoice);
                }}
              />
            </OnboardingStep>
          )}

          {/* STEP 2: Food Allergies & Intolerances */}
          {step === 2 && (
            <OnboardingStep
              title="Any food allergies or intolerances?"
              description="Excluded ingredients will never appear in your daily meals or recipes."
            >
              <Select
                options={getAllergyOptions(dietaryPreference)}
                selectedOptions={selectedAllergies}
                multiple
                onSelectOption={handleSelectAllergy}
              />
              <View style={styles.customAllergyWrapper}>
                <Text variant="subhead" weight="600" style={styles.customAllergyLabel}>
                  Other allergies, separated by commas (optional)
                </Text>
                <TextInput
                  defaultValue={customAllergyRef.current}
                  onChangeText={(txt) => {
                    customAllergyRef.current = txt;
                  }}
                  placeholder="e.g. sesame, mustard"
                  containerStyle={{ width: "100%" }}
                />
              </View>
            </OnboardingStep>
          )}

          {/* STEP 3: Foods to leave out */}
          {step === 3 && (
            <OnboardingStep
              title="Anything you don't want to eat?"
              description={currentPlan ? "Tap anything from your last plan you didn't enjoy, or foods you'd rather skip. We'll leave them out." : "Search for foods you'd rather skip, or tap one below. We'll leave them out of your plan."}
            >
              <FoodDislikePicker
                diet={dietaryPreference}
                planFoods={planFoods}
                selected={dislikedFoods}
                onChange={setDislikedFoods}
              />
            </OnboardingStep>
          )}

          {/* STEP 4: Meals a day and kitchen appliances */}
          {step === 4 && (
            <OnboardingStep title="Your meals and kitchen" description="We've picked the best number of meals for your calorie target. Change it if your day works differently.">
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
                  What can you cook with?
                </Text>
                <AppliancePicker value={appliances} onChange={setAppliances} />
              </View>
              <View style={styles.customAllergyWrapper}>
                <PantryPicker value={pantryStaples} onChange={setPantryStaples} />
              </View>
            </OnboardingStep>
          )}

          {/* STEP 5: Time and cooking: minutes per meal, who cooks, leftovers */}
          {step === COOKING_STEP && (
            <OnboardingStep title="Time and cooking" description="We'll keep each meal within the time you have, and plan around meals someone else makes.">
              <CookingPicker value={cooking} onChange={setCooking} hasFridge={appliances.includes("fridge")} />
              <ListSection style={styles.sectionGap}>
                <ListRow
                  title="Weekend banking"
                  subtitle="Trim 150 kcal Mon–Fri to bank +750 kcal for Saturday social dinner."
                  trailing={
                    <Switch
                      value={weekendBanking}
                      onValueChange={setWeekendBanking}
                      accessibilityLabel="Weekend banking"
                    />
                  }
                />
                <ListRow
                  title="Ramzan fasting schedule"
                  subtitle="Use Sehri, Iftar (+ optional Post-Taraweeh Snack), evening-only water reminders & lighter training volume."
                  trailing={
                    <Switch
                      value={ramzanMode}
                      onValueChange={setRamzanMode}
                      accessibilityLabel="Ramzan fasting schedule"
                    />
                  }
                />
              </ListSection>
              <View style={styles.customAllergyWrapper}>
                <Text variant="subhead" weight="600" style={styles.customAllergyLabel}>
                  Special dietary / kitchen note (optional)
                </Text>
                <TextInput
                  defaultValue={constraintNoteRef.current}
                  onChangeText={(txt) => {
                    constraintNoteRef.current = txt;
                  }}
                  placeholder="e.g. No onion/garlic on Tuesdays, only have a kettle"
                  containerStyle={{ width: "100%" }}
                />
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={applyingConstraints}
                  onPress={() => void applyConstraintNote()}
                >
                  {applyingConstraints ? "Applying..." : "Apply note"}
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
              title="What's your monthly food budget, per person?"
              description="For one person's groceries, cooked at home. We keep the plan's daily cost under it."
            >
              {!feasibility.feasible && feasibility.dailyBudget !== undefined ? (
                <Surface style={styles.tradeoffCard}>
                  <View style={[styles.tradeoffPill, continuousCurve, { backgroundColor: color("diet", 0.16) }]}>
                    <Text variant="overline" tone="diet">
                      Trade-off
                    </Text>
                  </View>
                  <Text variant="headline">Budget vs protein trade-off</Text>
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
                      const monthly = steppedDaily * DAYS_PER_MONTH;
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
                        setProgrammaticBudget(String(feasibility.minimumDailyBudget * DAYS_PER_MONTH));
                      }}
                    >
                      {`Raise budget to ${localeInfo.currencySymbol}${(feasibility.minimumDailyBudget * DAYS_PER_MONTH).toLocaleString()}/mo`}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onPress={() => {
                        setCustomProteinG(feasibility.achievableProteinAtBudgetG);
                      }}
                    >
                      {`Adjust protein to ${feasibility.achievableProteinAtBudgetG}g/day`}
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
                  Custom Monthly Budget (optional)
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
                  placeholder={`e.g. ${localeInfo.currencySymbol}5000`}
                  keyboardType="numeric"
                  returnKeyType="go"
                  onSubmitEditing={handleStartGeneration}
                  containerStyle={{ width: "100%" }}
                />
              </View>
              <View style={styles.customAllergyWrapper}>
                <Text variant="subhead" weight="600" style={styles.customAllergyLabel}>
                  City price tier
                </Text>
                <Select
                  options={[
                    { name: "tier1", label: "Tier-1 metro (1.15×)", description: "Bengaluru, Mumbai, Delhi NCR", Icon: Building2Icon },
                    { name: "tier2", label: "Tier-2 / 3 city (1.0×)", description: "Jaipur, Indore, Lucknow, Panipat", Icon: MapPinIcon },
                  ]}
                  selectedOptions={[cityTier]}
                  onSelectOption={(v) => {
                    setCityTier(v as CityTier);
                  }}
                />
              </View>
              <View style={styles.customAllergyWrapper}>
                <Text variant="subhead" weight="600" style={styles.customAllergyLabel}>
                  Local staple prices (optional)
                </Text>
                {PRICED_STAPLES.map((staple) => (
                  <TextInput
                    key={staple}
                    label={STAPLE_PRICE_LABELS[staple] ?? staple}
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
            </OnboardingStep>
          )}
        </OnboardingStepLayout>
      </Animated.View>
    </OnboardingSectionLayout>
  );
}

const makeStyles = (color: ReturnType<typeof useColors>["color"]) =>
  StyleSheet.create({
    customAllergyWrapper: {
      marginTop: space["2xl"],
      gap: space.sm,
      paddingBottom: space["2xl"],
    },
    customAllergyLabel: {
      color: color("textSecondary"),
    },
    sectionGap: {
      marginTop: space.lg,
    },
    tradeoffCard: {
      marginBottom: space.lg,
      gap: space.sm,
    },
    tradeoffPill: {
      alignSelf: "flex-start",
      paddingHorizontal: space.sm,
      paddingVertical: 2,
      borderRadius: radius.sm,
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
  });

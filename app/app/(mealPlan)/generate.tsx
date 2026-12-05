import React, { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Href, useRouter } from "expo-router";
import Animated, {
  EntryAnimationsValues,
  ExitAnimationsValues,
  LayoutAnimation,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

import DietGenerating from "@/components/diet/DietGenerating";
import { getAllergyOptions, getBudgetOptions, getCulinaryOptions, getDietaryOptions } from "@/components/mealPlan/planOptions";
import { useTranslation } from "@/lib/i18n";
import { Toast } from "@/components/ui/Toast";
import { space } from "@/lib/ui/tokens";
import OnboardingSectionLayout from "@/components/onboarding/OnboardingSectionLayout";
import OnboardingStepLayout from "@/components/onboarding/OnboardingStepLayout";
import OnboardingStep from "@/components/onboarding/OnboardingStep";
import Select from "@/components/ui/Select";
import TextInput from "@/components/ui/TextInput";
import Text from "@/components/ui/Text";
import getColor from "@/lib/ui/getColor";
import { useMealPlan, useProfile } from "@/lib/db/hooks";
import { updateProfileData } from "@/lib/db/repositories/profileRepository";
import { saveActiveMealPlan } from "@/lib/db/repositories/mealPlanRepository";
import { dietIncludesMeat, generatePersonalizedMealPlan } from "@/lib/mealPlan/generateMealPlan";
import MeatDaysPicker from "@/components/mealPlan/MeatDaysPicker";
import FoodDislikePicker from "@/components/mealPlan/FoodDislikePicker";
import AppliancePicker from "@/components/mealPlan/AppliancePicker";
import { CoffeeIcon, SunIcon, UtensilsIcon } from "lucide-react-native";
import type { SelectOption } from "@/components/ui/Select";
import { DEFAULT_KITCHEN_APPLIANCES, type KitchenAppliance } from "@/shared/domain";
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
  getCulinaryMeta,
  getDietaryPreferenceLabel,
} from "@/lib/mealPlan/labels";
import { getUserLocaleInfo } from "@/lib/units/localization";
import useThemedStyles from "@/lib/ui/useThemedStyles";

const CHECKLIST_KEYS = ["macros", "diet", "cuisine", "allergens", "budget"] as const;

/** Steps: diet, cuisine, allergies, foods to leave out, kitchen (meals a day and appliances), budget. */
const STEP_COUNT = 6;
const LAST_STEP = STEP_COUNT - 1;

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

  // Built each render so labels follow the active language.
  const culinaryOptions = getCulinaryOptions(currentData?.country);
  const budgetOptions = getBudgetOptions(currentData?.country);

  const transitionDirection = useSharedValue<-1 | 0 | 1>(0);
  const [step, setStep] = useState(0);

  const [dietaryPreference, setDietaryPreference] = useState<DietaryPreference>(() => {
    const pref = currentData?.dietaryPreference;
    if (pref === "veg") return "vegetarian";
    return pref ?? "none";
  });

  const [meatDays, setMeatDays] = useState<number[] | undefined>(currentData?.meatDays);

  const [culinaryPreference, setCulinaryPreference] = useState<CulinaryPreference>(
    (currentData?.culinaryPreference as CulinaryPreference | undefined) ?? "auto"
  );

  const [selectedAllergies, setSelectedAllergies] = useState<string[]>(() => {
    if (currentData?.allergies && currentData.allergies.length > 0) {
      return currentData.allergies;
    }
    return ["none"];
  });

  const [customAllergyText, setCustomAllergyText] = useState("");

  const [dislikedFoods, setDislikedFoods] = useState<string[]>(() => currentData?.dislikedFoods ?? []);
  const [customDislikeText, setCustomDislikeText] = useState("");
  const planFoods = useMemo(
    () =>
      [...(currentPlan?.meals ?? []), ...(currentPlan?.vegDay?.meals ?? [])].flatMap((m) => m.foods.map((f) => f.name)),
    [currentPlan]
  );

  // Meals a day: the ideal for today's targets unless the user picked another number.
  const idealMeals = idealMealsPerDay(profile.targets.calories, currentData?.goal);
  const [mealsPerDay, setMealsPerDay] = useState<MealsPerDay>(() =>
    resolveMealsPerDay(currentData?.mealsPerDay, profile.targets.calories, currentData?.goal)
  );
  const mealsOptions: SelectOption[] = MEALS_PER_DAY_OPTIONS.map((n) => ({
    name: String(n),
    label:
      n === idealMeals
        ? `${t("planGen.mealsCount", { count: n })} · ${t("planGen.recommended")}`
        : t("planGen.mealsCount", { count: n }),
    description: t(`planGen.meals${n}Desc`),
    Icon: n === 3 ? UtensilsIcon : n === 4 ? CoffeeIcon : SunIcon,
  }));
  const [appliances, setAppliances] = useState<KitchenAppliance[]>(
    () => currentData?.kitchenAppliances ?? DEFAULT_KITCHEN_APPLIANCES
  );

  const [budgetTier, setBudgetTier] = useState<string>(
    currentData?.monthlyBudget ?? "moderate"
  );
  const [customBudgetText, setCustomBudgetText] = useState("");

  // Generation state
  const [isGenerating, setIsGenerating] = useState(false);
  const [currentStageIdx, setCurrentStageIdx] = useState(0);
  const [completedChecklistCount, setCompletedChecklistCount] = useState(0);

  const generationStages = useMemo(
    () => [
      t("planGen.stage.macros"),
      t("planGen.stage.diet", { name: getDietaryPreferenceLabel(dietaryPreference) }),
      t("planGen.stage.cuisine", { name: getCulinaryMeta(culinaryPreference, currentData?.country).label }),
      t("planGen.stage.allergens"),
      t("planGen.stage.budget", { currency: localeInfo.currencySymbol }),
      t("planGen.stage.ready"),
    ],
    [dietaryPreference, culinaryPreference, currentData?.country, localeInfo.currencySymbol, t]
  );

  const handleSelectDiet = (name: string) => {
    setDietaryPreference(name as DietaryPreference);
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

  const handleSelectBudget = (name: string) => {
    setBudgetTier(name);
  };

  const handleStartGeneration = () => {
    setIsGenerating(true);

    const activeAllergens = selectedAllergies.filter((a) => a !== "none");
    const extraAllergens = customAllergyText
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    const allAllergies = Array.from(new Set([...activeAllergens, ...extraAllergens]));
    const typedDislikes = customDislikeText
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    const allDislikes = Array.from(new Set([...dislikedFoods, ...typedDislikes]));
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
              customBudgetText.trim().length > 0
                ? `${localeInfo.currencySymbol}${customBudgetText.trim()}`
                : budgetTier;

            const plan = await generatePersonalizedMealPlan({
              dietaryPreference,
              culinaryPreference,
              allergies: allAllergies,
              monthlyBudget: finalMonthlyBudget,
              mealsPerDay,
              variant,
              avoidFoods: allDislikes.length > 0 ? allDislikes : undefined,
              targetCalories: profile.targets.calories,
              targetMacros: {
                protein: profile.targets.protein,
                fat: profile.targets.fat,
                carbs: profile.targets.carbs,
              },
              profile: currentData ? { ...currentData, meatDays, kitchenAppliances: appliances } : undefined,
            });

            saveActiveMealPlan(plan);
            track("meal_plan_generated", { duration_ms: Date.now() - startedAt, meal_count: plan.meals.length });

            if (currentData) {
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
              });
            }

            setTimeout(() => {
              router.replace("/app/(tabs)/diet" as Href);
            }, 500);
          } catch {
            track("meal_plan_generation_failed", { duration_ms: Date.now() - startedAt });
            setIsGenerating(false);
            Toast.show({ text: t("dietPlan.generateFailed"), variant: "error" });
          }
        })();
      }
    }, 450);
  };

  const handleNext = () => {
    if (step === LAST_STEP) {
      handleStartGeneration();
      return;
    }

    transitionDirection.value = 1;
    setStep((prev) => prev + 1);
  };

  const handleBack = () => {
    if (step === 0) {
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
      onBack={handleBack}
      nextButtonText={step === LAST_STEP ? t("planGen.generate") : t("common.next")}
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
          currentStep={step}
          showHeader={true}
          scrollView={true}
        >
          {/* STEP 0: Dietary & Religious Guidelines */}
          {step === 0 && (
            <OnboardingStep
              title={t("planGen.dietTitle")}
              description={t("planGen.dietDesc")}
            >
              <Select
                options={getDietaryOptions()}
                selectedOptions={[dietaryPreference]}
                onSelectOption={handleSelectDiet}
                animated
                animationDelay={100}
              />
              {dietIncludesMeat(dietaryPreference) ? (
                <MeatDaysPicker value={meatDays} onChange={setMeatDays} />
              ) : null}
            </OnboardingStep>
          )}

          {/* STEP 1: Regional Culinary Preference */}
          {step === 1 && (
            <OnboardingStep
              title={t("planGen.cuisineTitle")}
              description={t("planGen.cuisineDesc")}
            >
              <Select
                options={culinaryOptions}
                selectedOptions={[culinaryPreference]}
                onSelectOption={handleSelectCulinary}
                animated
                animationDelay={100}
              />
            </OnboardingStep>
          )}

          {/* STEP 2: Food Allergies & Intolerances */}
          {step === 2 && (
            <OnboardingStep
              title={t("allergy.title")}
              description={t("planGen.allergyDesc")}
            >
              <Select
                options={getAllergyOptions()}
                selectedOptions={selectedAllergies}
                onSelectOption={handleSelectAllergy}
                animated
                animationDelay={100}
              />
              <View style={styles.customAllergyWrapper}>
                <Text size="14" weight="600" style={styles.customAllergyLabel}>
                  {t("planGen.otherAllergies")}
                </Text>
                <TextInput
                  value={customAllergyText}
                  onChangeText={setCustomAllergyText}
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
                planFoods={planFoods}
                selected={dislikedFoods}
                onChange={setDislikedFoods}
              />
              <View style={styles.customAllergyWrapper}>
                <Text size="14" weight="600" style={styles.customAllergyLabel}>
                  {t("planGen.otherDislikes")}
                </Text>
                <TextInput
                  value={customDislikeText}
                  onChangeText={setCustomDislikeText}
                  placeholder={t("planGen.otherDislikesHint")}
                  containerStyle={{ width: "100%" }}
                />
              </View>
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
                <Text size="14" weight="600" style={styles.customAllergyLabel}>
                  {t("planGen.appliancesTitle")}
                </Text>
                <AppliancePicker value={appliances} onChange={setAppliances} />
              </View>
            </OnboardingStep>
          )}

          {/* STEP 5: Monthly Grocery Budget */}
          {step === 5 && (
            <OnboardingStep
              title={t("budgetTier.title")}
              description={t("planGen.budgetDesc")}
            >
              <Select
                options={budgetOptions}
                selectedOptions={[budgetTier]}
                onSelectOption={handleSelectBudget}
                animated
                animationDelay={100}
              />
              <View style={styles.customAllergyWrapper}>
                <Text size="14" weight="600" style={styles.customAllergyLabel}>
                  {t("planGen.customBudget")}
                </Text>
                <TextInput
                  value={customBudgetText}
                  onChangeText={setCustomBudgetText}
                  placeholder={t("planGen.budgetHint", { value: `${localeInfo.currencySymbol}${localeInfo.isIndianRegion ? "5000" : "250"}` })}
                  keyboardType="numeric"
                  containerStyle={{ width: "100%" }}
                />
              </View>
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
  });

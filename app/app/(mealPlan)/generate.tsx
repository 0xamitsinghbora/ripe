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
import { allergyOptions, dietaryOptions, getBudgetOptions, getCulinaryOptions } from "@/components/mealPlan/planOptions";
import { Toast } from "@/components/ui/Toast";
import { space } from "@/lib/ui/tokens";
import OnboardingSectionLayout from "@/components/onboarding/OnboardingSectionLayout";
import OnboardingStepLayout from "@/components/onboarding/OnboardingStepLayout";
import OnboardingStep from "@/components/onboarding/OnboardingStep";
import Select from "@/components/ui/Select";
import TextInput from "@/components/ui/TextInput";
import Text from "@/components/ui/Text";
import getColor from "@/lib/ui/getColor";
import { useProfile } from "@/lib/db/hooks";
import { updateProfileData } from "@/lib/db/repositories/profileRepository";
import { saveActiveMealPlan } from "@/lib/db/repositories/mealPlanRepository";
import { generatePersonalizedMealPlan } from "@/lib/mealPlan/generateMealPlan";
import {
  DietaryPreference,
  CulinaryPreference,
  getCulinaryMeta,
  getDietaryPreferenceLabel,
} from "@/lib/mealPlan/regionalDatabases";
import { getUserLocaleInfo } from "@/lib/units/localization";
import useThemedStyles from "@/lib/ui/useThemedStyles";

const stageChecklist = [
  "Caloric & Macro Calculation as per Goal",
  "Dietary Preference & Religious Guidelines",
  "Regional Cuisine & Localized Staples",
  "Allergen Exclusion (Lactose, Gluten, etc.)",
  "Budget-Optimized Portion Sizing in Grams",
];

export default function GenerateMealPlanScreen() {
  const styles = useThemedStyles(makeStyles);
  const router = useRouter();
  const profile = useProfile();
  const currentData = profile.data;

  const localeInfo = useMemo(
    () => getUserLocaleInfo(currentData?.country),
    [currentData?.country]
  );

  const culinaryOptions = useMemo(() => getCulinaryOptions(currentData?.country), [currentData?.country]);
  const budgetOptions = useMemo(() => getBudgetOptions(currentData?.country), [currentData?.country]);

  const transitionDirection = useSharedValue<-1 | 0 | 1>(0);
  const [step, setStep] = useState(0);

  const [dietaryPreference, setDietaryPreference] = useState<DietaryPreference>(() => {
    const pref = currentData?.dietaryPreference;
    if (pref === "veg") return "vegetarian";
    return pref ?? "none";
  });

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
      "Analyzing Caloric & Macro Targets for Goal...",
      `Applying ${getDietaryPreferenceLabel(dietaryPreference)} Dietary Guidelines...`,
      `Selecting Authentic ${getCulinaryMeta(culinaryPreference, currentData?.country).label} Staples...`,
      "Excluding Allergens (Lactose, Gluten, etc.)...",
      `Optimizing Portion Sizing for Monthly Budget (${localeInfo.currencySymbol})...`,
      "Meal Plan Ready!",
    ],
    [dietaryPreference, culinaryPreference, currentData?.country, localeInfo.currencySymbol]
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
              mealsPerDay: 3,
              targetCalories: profile.targets.calories,
              targetMacros: {
                protein: profile.targets.protein,
                fat: profile.targets.fat,
                carbs: profile.targets.carbs,
              },
              profile: currentData,
            });

            saveActiveMealPlan(plan);

            if (currentData) {
              updateProfileData({
                ...currentData,
                dietaryPreference,
                culinaryPreference,
                allergies: allAllergies,
                monthlyBudget: finalMonthlyBudget,
              });
            }

            setTimeout(() => {
              router.replace("/app/(tabs)/diet" as Href);
            }, 500);
          } catch {
            setIsGenerating(false);
            Toast.show({ text: "Couldn't generate a plan. Try again.", variant: "error" });
          }
        })();
      }
    }, 450);
  };

  const handleNext = () => {
    if (step === 3) {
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
      nextButtonText={step === 3 ? "Generate Plan" : "Next"}
    >
      <Animated.View
        key={`mealplan-step-${step}`}
        style={{ flex: 1 }}
        entering={enteringAnimation}
        exiting={exitingAnimation}
      >
        <OnboardingStepLayout
          sectionName="Meal Plan"
          numSteps={4}
          currentStep={step}
          showHeader={true}
          scrollView={true}
        >
          {/* STEP 0: Dietary & Religious Guidelines */}
          {step === 0 && (
            <OnboardingStep
              title="What's your dietary preference?"
              description="Select your religious or cultural dietary lifestyle for strict ingredient compliance."
            >
              <Select
                options={dietaryOptions}
                selectedOptions={[dietaryPreference]}
                onSelectOption={handleSelectDiet}
                animated
                animationDelay={100}
              />
            </OnboardingStep>
          )}

          {/* STEP 1: Regional Culinary Preference */}
          {step === 1 && (
            <OnboardingStep
              title="Which culinary cuisine do you prefer?"
              description="We'll select authentic regional staples, recipes, and seasonal flavors for your plan."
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
              title="Any food allergies or intolerances?"
              description="Excluded ingredients will never appear in your daily meals or recipes."
            >
              <Select
                options={allergyOptions}
                selectedOptions={selectedAllergies}
                onSelectOption={handleSelectAllergy}
                animated
                animationDelay={100}
              />
              <View style={styles.customAllergyWrapper}>
                <Text size="14" weight="600" style={styles.customAllergyLabel}>
                  Other Allergies (optional)
                </Text>
                <TextInput
                  value={customAllergyText}
                  onChangeText={setCustomAllergyText}
                  placeholder="e.g. sesame, mustard, corn (comma separated)"
                  containerStyle={{ width: "100%" }}
                />
              </View>
            </OnboardingStep>
          )}

          {/* STEP 3: Monthly Grocery Budget */}
          {step === 3 && (
            <OnboardingStep
              title="What's your monthly grocery budget?"
              description="We balance expensive superfoods vs economical staples to hit your target."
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
                  Custom Monthly Budget (optional)
                </Text>
                <TextInput
                  value={customBudgetText}
                  onChangeText={setCustomBudgetText}
                  placeholder={`e.g. ${localeInfo.currencySymbol}${localeInfo.isIndianRegion ? "5000" : "250"}`}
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

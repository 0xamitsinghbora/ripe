import React, { useEffect, useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Href, useRouter } from "expo-router";
import Animated, {
  cancelAnimation,
  Easing,
  EntryAnimationsValues,
  ExitAnimationsValues,
  FadeIn,
  FadeInDown,
  FadeOut,
  FadeOutDown,
  LayoutAnimation,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import AnimateableText from "react-native-animateable-text";
import {
  CheckIcon,
  CircleDollarSignIcon,
  EggIcon,
  FishIcon,
  FlameIcon,
  GlobeIcon,
  LeafIcon,
  Loader2Icon,
  SaladIcon,
  ScaleIcon,
  ShieldAlertIcon,
  ShieldCheckIcon,
  SoupIcon,
  SparklesIcon,
  UtensilsIcon,
  WalletIcon,
  WheatIcon,
} from "lucide-react-native";

import OnboardingSectionLayout from "@/components/onboarding/OnboardingSectionLayout";
import OnboardingStepLayout from "@/components/onboarding/OnboardingStepLayout";
import OnboardingStep from "@/components/onboarding/OnboardingStep";
import Select, { SelectOption } from "@/components/ui/Select";
import TextInput from "@/components/ui/TextInput";
import Title from "@/components/ui/Title";
import Description from "@/components/ui/Description";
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
import {
  getLocalizedBudgetOptions,
  getUserLocaleInfo,
} from "@/lib/units/localization";
import useThemedStyles from "@/lib/ui/useThemedStyles";
import useLegacyColor from "@/lib/ui/useLegacyColor";

const dietaryOptions: SelectOption[] = [
  {
    name: "none",
    label: "No Preference",
    description: "Balanced omnivore diet with poultry, meat, fish, eggs, dairy & plants.",
    Icon: UtensilsIcon,
  },
  {
    name: "vegetarian",
    label: "Vegetarian",
    description: "Plant-based foods, dairy, paneer, legumes & grains. No meat or fish.",
    Icon: SaladIcon,
  },
  {
    name: "vegan",
    label: "Vegan",
    description: "100% plant-powered. No meat, dairy, eggs, or animal products.",
    Icon: LeafIcon,
  },
  {
    name: "eggetarian",
    label: "Eggetarian",
    description: "Vegetarian diet with whole eggs & egg whites permitted. No meat or seafood.",
    Icon: EggIcon,
  },
  {
    name: "jain",
    label: "Jain Vegetarian",
    description: "Lacto-vegetarian with complete exclusion of root vegetables (potatoes, onions, garlic).",
    Icon: SparklesIcon,
  },
  {
    name: "pescatarian",
    label: "Pescatarian",
    description: "Plant-based and vegetarian foods plus fish and seafood. No poultry or red meat.",
    Icon: FishIcon,
  },
  {
    name: "halal",
    label: "Halal",
    description: "Halal guidelines with strict exclusion of pork, lard, gelatin, and alcohol.",
    Icon: ShieldCheckIcon,
  },
  {
    name: "kosher",
    label: "Kosher",
    description: "Kosher rules with strict separation of meat and dairy, and kosher seafood.",
    Icon: ScaleIcon,
  },
];

const allergyOptions: SelectOption[] = [
  {
    name: "none",
    label: "No Allergies",
    description: "No known food allergies or intolerances.",
    Icon: CheckIcon,
  },
  {
    name: "lactose",
    label: "Lactose / Dairy",
    description: "No milk, cheese, yogurt, whey, butter, or paneer.",
    Icon: ShieldAlertIcon,
  },
  {
    name: "gluten",
    label: "Gluten / Wheat",
    description: "No wheat, barley, rye, or traditional flour products.",
    Icon: WheatIcon,
  },
  {
    name: "nuts",
    label: "Peanuts & Tree Nuts",
    description: "No peanuts, almonds, walnuts, cashews, or nut butters.",
    Icon: ShieldAlertIcon,
  },
  {
    name: "shellfish",
    label: "Shellfish & Seafood",
    description: "No shrimp, crab, lobster, fish, or mollusks.",
    Icon: ShieldAlertIcon,
  },
  {
    name: "eggs",
    label: "Eggs",
    description: "No whole eggs, egg whites, or egg-based ingredients.",
    Icon: ShieldAlertIcon,
  },
  {
    name: "soy",
    label: "Soy & Soybeans",
    description: "No tofu, edamame, soy milk, or soy sauce.",
    Icon: ShieldAlertIcon,
  },
];

const stageChecklist = [
  "Caloric & Macro Calculation as per Goal",
  "Dietary Preference & Religious Guidelines",
  "Regional Cuisine & Localized Staples",
  "Allergen Exclusion (Lactose, Gluten, etc.)",
  "Budget-Optimized Portion Sizing in Grams",
];

const AnimatedLoaderIcon = Animated.createAnimatedComponent(Loader2Icon);

function LucideSpinner({ color, size = 18 }: { color: string; size?: number }) {
  const rotation = useSharedValue(0);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotation.value}deg` }],
  }));

  useEffect(() => {
    rotation.value = withRepeat(
      withTiming(360, { duration: 900, easing: Easing.linear }),
      -1,
      false
    );

    return () => {
      cancelAnimation(rotation);
      rotation.value = 0;
    };
  }, [rotation]);

  return (
    <AnimatedLoaderIcon
      style={animatedStyle}
      size={size}
      color={color}
      strokeWidth={2.5}
    />
  );
}

export default function GenerateMealPlanScreen() {
  const getColor = useLegacyColor();
  const styles = useThemedStyles(makeStyles);
  const router = useRouter();
  const profile = useProfile();
  const currentData = profile.data;

  const localeInfo = useMemo(
    () => getUserLocaleInfo(currentData?.country),
    [currentData?.country]
  );
  const localizedBudgets = useMemo(
    () => getLocalizedBudgetOptions(currentData?.country),
    [currentData?.country]
  );

  const autoDetectedCulinaryMeta = useMemo(
    () => getCulinaryMeta("auto", currentData?.country),
    [currentData?.country]
  );

  const culinaryOptions: SelectOption[] = useMemo(
    () => [
      {
        name: "auto",
        label: autoDetectedCulinaryMeta.label,
        description: autoDetectedCulinaryMeta.description,
        Icon: GlobeIcon,
      },
      {
        name: "east_asian",
        label: "East Asian Cuisine",
        description:
          "Steamed rice, soba noodles, tofu, edamame, salmon, mackerel, miso soup, bok choy & nori.",
        Icon: SoupIcon,
      },
      {
        name: "mediterranean",
        label: "Mediterranean Cuisine",
        description:
          "Extra virgin olive oil, lentils, chickpeas, Greek yogurt, feta, sardines, wild tuna & sourdough.",
        Icon: SaladIcon,
      },
      {
        name: "latin_american",
        label: "Latin American Cuisine",
        description:
          "Black beans, pinto beans, corn tortillas, plantains, flank steak, avocado & queso fresco.",
        Icon: FlameIcon,
      },
      {
        name: "middle_eastern",
        label: "Middle Eastern Cuisine",
        description:
          "Hummus, tahini, shorbat adas lentil soup, mujaddara, labneh, chicken shish tawook & halloumi.",
        Icon: SparklesIcon,
      },
      {
        name: "indian",
        label: "South Asian / Indian Cuisine",
        description:
          "Whole wheat roti, dals, chole, rajma, paneer, curd, khichdi, poha & wholesome desi staples.",
        Icon: UtensilsIcon,
      },
      {
        name: "global",
        label: "Global / Western Cuisine",
        description:
          "Rolled oats, quinoa, grilled chicken breast, Atlantic salmon, sweet potato, Greek yogurt & greens.",
        Icon: GlobeIcon,
      },
    ],
    [autoDetectedCulinaryMeta]
  );

  const budgetOptions: SelectOption[] = useMemo(
    () =>
      localizedBudgets.map((b) => ({
        name: b.id,
        label: `${b.label} (${b.amountFormatted})`,
        description: `${b.dailyRateFormatted} • ${b.description}`,
        Icon:
          b.id === "budget"
            ? WalletIcon
            : b.id === "moderate"
            ? CircleDollarSignIcon
            : SparklesIcon,
      })),
    [localizedBudgets]
  );

  const transitionDirection = useSharedValue<-1 | 0 | 1>(0);
  const [step, setStep] = useState(0);

  const [dietaryPreference, setDietaryPreference] = useState<DietaryPreference>(() => {
    const pref = currentData?.dietaryPreference;
    if (pref === "veg") return "vegetarian";
    return pref ?? "none";
  });

  const [culinaryPreference, setCulinaryPreference] = useState<CulinaryPreference>(
    (currentData?.culinaryPreference as CulinaryPreference) ?? "auto"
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
  const progress = useSharedValue(0);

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

  const animatedProps = {
    progress: useAnimatedProps(() => ({
      text: `${Math.round(progress.value)}%`,
    })),
  };

  const progressIndicatorStyle = useAnimatedStyle(() => ({
    width: `${progress.value}%`,
  }));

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
        progress.value = withTiming((current / stageChecklist.length) * 100, {
          duration: 350,
        });
      } else {
        clearInterval(interval);
        setCurrentStageIdx(stageChecklist.length);
        setCompletedChecklistCount(stageChecklist.length);
        progress.value = withTiming(100, { duration: 300 });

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
      <View style={styles.generatingContainer}>
        <View style={styles.topContainer}>
          <AnimateableText
            animatedProps={animatedProps.progress}
            style={styles.progressText}
          />
          <Title size="28" style={styles.generatingTitle}>
            We&apos;re creating your meal plan
          </Title>
        </View>

        <View style={styles.bottomContainer}>
          <Animated.View
            key={currentStageIdx}
            entering={FadeInDown.duration(350)}
            exiting={FadeOutDown.duration(350)}
          >
            <Description style={styles.description}>
              {generationStages[currentStageIdx] ?? ""}
            </Description>
          </Animated.View>

          <View style={styles.recommendationsContainer}>
            <View style={styles.progressContainer}>
              <Animated.View
                style={[styles.progressIndicator, progressIndicatorStyle]}
              />
            </View>
            <Title size="18" style={styles.recommendationsTitle}>
              Plan Configuration
            </Title>
            {stageChecklist.map((item, i) => {
              const isCompleted = i < completedChecklistCount;
              const isLoading = i === completedChecklistCount && i < stageChecklist.length;

              return (
                <View key={i} style={styles.recommendationContainer}>
                  <Text size="16">&bull; {item}</Text>
                  <View style={styles.recommendationLoading}>
                    <Animated.View
                      key={isCompleted ? "done" : isLoading ? "load" : "wait"}
                      entering={FadeIn.duration(150)}
                      exiting={FadeOut.duration(150)}
                      style={styles.recommendationAnimatedContainer}
                    >
                      {isCompleted ? (
                        <CheckIcon
                          size={18}
                          strokeWidth={2.5}
                          color={getColor("primary")}
                        />
                      ) : isLoading ? (
                        <LucideSpinner color={getColor("primary")} />
                      ) : (
                        <View style={styles.recommendationPlaceholder} />
                      )}
                    </Animated.View>
                  </View>
                </View>
              );
            })}
          </View>
        </View>
      </View>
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
    marginTop: 20,
    gap: 8,
    paddingBottom: 20,
  },
  customAllergyLabel: {
    color: getColor("mutedForeground"),
  },
  generatingContainer: {
    flex: 1,
    paddingTop: 60,
    paddingBottom: 32,
    justifyContent: "space-between",
  },
  topContainer: {
    alignItems: "center",
    gap: 8,
  },
  progressText: {
    color: getColor("primary"),
    fontSize: 56,
    fontWeight: "700",
  },
  generatingTitle: {
    textAlign: "center",
  },
  bottomContainer: {
    gap: 20,
  },
  description: {
    textAlign: "center",
  },
  recommendationsContainer: {
    gap: 16,
    paddingHorizontal: 20,
  },
  progressContainer: {
    width: "100%",
    height: 6,
    backgroundColor: getColor("muted"),
    borderRadius: 9999,
    overflow: "hidden",
  },
  progressIndicator: {
    height: "100%",
    backgroundColor: getColor("primary"),
    borderRadius: 9999,
  },
  recommendationsTitle: {
    color: getColor("foreground"),
  },
  recommendationContainer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  recommendationLoading: {
    width: 24,
    height: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  recommendationAnimatedContainer: {
    position: "absolute",
  },
  recommendationPlaceholder: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: getColor("muted"),
  },
});

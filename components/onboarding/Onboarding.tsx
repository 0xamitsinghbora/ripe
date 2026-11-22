import { useCallback, useEffect, useState } from "react";
import {
  OnboardingContextValue,
  useOnboardingContext,
} from "@/context/OnboardingContext";
import OnboardingSex from "./steps/basics/OnboardingSex";
import OnboardingBirthDate from "./steps/basics/OnboardingBirthDate";
import OnboardingHeight from "./steps/basics/OnboardingHeight";
import OnboardingWeight from "./steps/basics/OnboardingWeight";
import OnboardingActivityLevel from "./steps/basics/OnboardingActivityLevel";
import OnboardingGoal from "./steps/goal/OnboardingGoal";
import OnboardingDietaryPreference from "./steps/basics/OnboardingDietaryPreference";
import { Href, useRouter } from "expo-router";
import OnboardingSectionLayout from "./OnboardingSectionLayout";
import OnboardingStepLayout from "./OnboardingStepLayout";
import Animated, {
  EntryAnimationsValues,
  ExitAnimationsValues,
  LayoutAnimation,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { usePreventRemove } from "@react-navigation/native";
import { Platform } from "react-native";
import { completeOnboarding as saveOnboarding } from "@/lib/db/repositories/profileRepository";
import type { ProfileData, Targets } from "@/lib/db/types";
import { useTranslation } from "@/lib/i18n";
import { detectUserCountry } from "@/lib/units/countries";
import computeNutritionTargets, {
  NutritionInputs,
} from "@/lib/nutrition/computeNutritionTargets";

export type OnboardingSectionType = {
  name: string;
  steps: {
    screen: React.ReactElement;
    completed: (context: OnboardingContextValue) => boolean;
    skip: (context: OnboardingContextValue) => boolean;
    showHeader: boolean;
    scrollView: boolean;
    isFullScreen?: boolean;
  }[];
};

const sections: OnboardingSectionType[] = [
  {
    name: "Quick Setup",
    steps: [
      {
        screen: <OnboardingSex key="sex" />,
        completed: ({ data }) => data.sex !== undefined,
        skip: () => false,
        showHeader: true,
        scrollView: true,
      },
      {
        screen: <OnboardingBirthDate key="birth-date" />,
        completed: () => true,
        skip: () => false,
        showHeader: true,
        scrollView: false,
      },
      {
        screen: <OnboardingHeight key="height" />,
        completed: () => true,
        skip: () => false,
        showHeader: true,
        scrollView: false,
      },
      {
        screen: <OnboardingWeight key="weight" />,
        completed: () => true,
        skip: () => false,
        showHeader: true,
        scrollView: false,
      },
      {
        screen: <OnboardingActivityLevel key="activity-level" />,
        completed: ({ data }) => data.activityLevel !== undefined,
        skip: () => false,
        showHeader: true,
        scrollView: true,
      },
      {
        screen: <OnboardingGoal key="goal" />,
        completed: ({ data }) => data.goal !== undefined,
        skip: () => false,
        showHeader: true,
        scrollView: true,
      },
      {
        screen: <OnboardingDietaryPreference key="dietary-preference" />,
        completed: () => true,
        skip: () => false,
        showHeader: true,
        scrollView: true,
      },
    ],
  },
];

function deriveWeeklyWorkouts(
  activityLevel:
    | "sedentary"
    | "lightly_active"
    | "moderately_active"
    | "very_active",
): "0-2" | "3-5" | "6+" {
  switch (activityLevel) {
    case "sedentary":
    case "lightly_active":
      return "0-2";
    case "moderately_active":
      return "3-5";
    case "very_active":
      return "6+";
  }
}

function deriveLegacyActivityLevel(
  activityLevel:
    | "sedentary"
    | "lightly_active"
    | "moderately_active"
    | "very_active",
): "low" | "medium" | "high" {
  switch (activityLevel) {
    case "sedentary":
      return "low";
    case "lightly_active":
    case "moderately_active":
      return "medium";
    case "very_active":
      return "high";
  }
}

function buildNutritionArgs(data: ProfileData): NutritionInputs {
  const { sex, activityLevel, goal } = data;

  return {
    sex,
    birthDate: data.birthDate,
    height: data.height,
    weight: data.weight,
    activityLevel: deriveLegacyActivityLevel(activityLevel),
    weeklyWorkouts: data.weeklyWorkouts ?? deriveWeeklyWorkouts(activityLevel),
    training: "both",
    goal,
    liftingExperience: data.resistanceTrainingExperience ?? "beginner",
    cardioExperience: "beginner",
    weightChangeRate: data.weightChangeRate,
  };
}

export default function Onboarding() {
  const context = useOnboardingContext();
  const { data } = context;
  const router = useRouter();
  const { t } = useTranslation();
  const transitionDirection = useSharedValue<-1 | 0 | 1>(0);

  const [section, setSection] = useState(0);
  const [step, setStep] = useState(0);

  const [isCompletingOnboarding, setIsCompletingOnboarding] = useState(false);

  const currentSection = sections.at(section);
  const sectionName = currentSection ? t("onboarding.quickSetup") : "";
  const sectionSteps = currentSection?.steps ?? [];
  const currentStep = sectionSteps.at(step);
  const isCurrentStepComplete = currentStep?.completed(context) ?? true;
  const isNextDisabled = !isCurrentStepComplete || isCompletingOnboarding;

  const isLastSection = section === sections.length - 1;
  const isLastStepOfLastSection =
    isLastSection && step === sectionSteps.length - 1;
  const isFirstStep = section === 0 && step === 0;

  const handleCompleteOnboarding = useCallback(() => {
    if (isCompletingOnboarding) return;

    setIsCompletingOnboarding(true);

    const detected = detectUserCountry();
    const finalData: ProfileData = {
      country: data.country ?? detected.code,
      // Profiles saved before this field existed may lack it.
      measurementSystem:
        (data.measurementSystem as ProfileData["measurementSystem"] | undefined) ?? detected.measurementSystem,
      sex: data.sex ?? "male",
      birthDate: data.birthDate,
      height: data.height,
      weight: data.weight,
      activityLevel: data.activityLevel ?? "moderately_active",
      goal: data.goal ?? "maintain",
      targetWeight: data.targetWeight,
      weightChangeRate: data.weightChangeRate,
      resistanceTrainingExperience:
        data.resistanceTrainingExperience ?? "beginner",
      weeklyWorkouts: data.weeklyWorkouts ?? "3-5",
      trainingFocus: data.trainingFocus ?? "hypertrophy",
      bodyGoal: data.bodyGoal,
      dietaryPreference: data.dietaryPreference ?? "none",
      allergies: data.allergies ?? ["none"],
      monthlyBudget: data.monthlyBudget ?? "moderate",
      neck: data.neck,
      waist: data.waist,
      hip: data.hip,
    };

    let calculatedTargets: Targets;
    try {
      calculatedTargets = computeNutritionTargets(
        buildNutritionArgs(finalData),
      );
    } catch {
      calculatedTargets = {
        calories: 2200,
        protein: 150,
        carbs: 220,
        fat: 70,
      };
    }

    saveOnboarding({ data: finalData, targets: calculatedTargets });

    if (router.canDismiss()) router.dismissAll();
    router.replace("/app/(tabs)" as Href);
  }, [isCompletingOnboarding, data, router]);

  const handleNext = useCallback(() => {
    if (isNextDisabled) return;

    transitionDirection.value = 1;

    let nextStep = step;
    let nextSection = section;
    let found = false;

    while (!found) {
      nextStep++;
      const stepsInCurrentSection = sections[nextSection]?.steps ?? [];

      if (nextStep >= stepsInCurrentSection.length) {
        nextSection++;
        if (nextSection >= sections.length) {
          handleCompleteOnboarding();
          return;
        }
        nextStep = 0;
      }

      if (!sections[nextSection]?.steps[nextStep]?.skip(context)) {
        found = true;
      }
    }

    setSection(nextSection);
    setStep(nextStep);
  }, [
    isNextDisabled,
    step,
    section,
    context,
    transitionDirection,
    handleCompleteOnboarding,
  ]);

  const handleBack = () => {
    transitionDirection.value = -1;

    let nextStep = step;
    let nextSection = section;
    do {
      nextStep -= 1;
      if (nextStep < 0) {
        nextSection -= 1;
        if (nextSection < 0) {
          if (router.canGoBack()) {
            router.back();
          }
          return;
        }

        nextStep = sections[nextSection].steps.length - 1;
      }
    } while (sections.at(nextSection)?.steps.at(nextStep)?.skip(context));

    setSection(nextSection);
    setStep(nextStep);
  };

  const enteringAnimation = (
    values: EntryAnimationsValues,
  ): LayoutAnimation => {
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
            values.windowWidth * transitionDirection.value * -1,
        ),
      },
    };
  };

  const isAndroid = Platform.OS === "android";
  usePreventRemove(!isFirstStep && isAndroid, () => {
    handleBack();
  });

  useEffect(() => {
    if (currentStep?.skip(context)) {
      handleNext();
    }
  }, [context, currentStep, handleNext]);

  if (currentStep?.isFullScreen) {
    return currentStep.screen;
  }

  return (
    <OnboardingSectionLayout
      onNext={handleNext}
      onBack={handleBack}
      isNextDisabled={isNextDisabled}
      nextButtonText={
        isLastStepOfLastSection ? t("onboarding.getStarted") : t("common.next")
      }
      hideBack={isFirstStep}
    >
      <Animated.View
        key={`section-${section}-step-${step}`}
        style={{ flex: 1 }}
        entering={enteringAnimation}
        exiting={isAndroid ? undefined : exitingAnimation}
      >
        <OnboardingStepLayout
          sectionName={sectionName}
          numSteps={sectionSteps.length}
          currentStep={step}
          showHeader={currentStep?.showHeader ?? true}
          scrollView={currentStep?.scrollView ?? true}
        >
          {currentStep?.screen}
        </OnboardingStepLayout>
      </Animated.View>
    </OnboardingSectionLayout>
  );
}

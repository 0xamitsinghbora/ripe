import { useCallback, useEffect, useRef, useState } from "react";
import { track } from "@/lib/analytics";
import { useOnboardingContext } from "@/context/OnboardingContext";
import { planSteps, revealStep, type OnboardingStepType } from "./planSteps";
import OnboardingDietaryPreference from "./steps/basics/OnboardingDietaryPreference";
import { Href, useRouter } from "expo-router";
import Button from "@/components/ui/Button";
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
import buildNutritionInputs from "@/lib/nutrition/buildNutritionInputs";
import computeNutritionTargets from "@/lib/nutrition/computeNutritionTargets";
import { getSubscriptionStatus, isPurchasingAvailable } from "@/lib/subscription/subscription";

type OnboardingSectionType = {
  name: string;
  steps: OnboardingStepType[];
};

const sections: OnboardingSectionType[] = [
  {
    name: "Quick Setup",
    steps: [
      ...planSteps,
      {
        screen: <OnboardingDietaryPreference key="dietary-preference" />,
        completed: () => true,
        skip: () => false,
        showHeader: true,
        scrollView: true,
      },
      revealStep,
    ],
  },
];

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
      targetBodyFat: data.targetBodyFat,
      targetMuscle: data.targetMuscle,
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
      look: data.look,
      trouser: data.trouser,
      pushups: data.pushups,
      motivation: data.motivation,
      weighedAt: data.weighedAt,
      safety: data.safety,
      goalOption: data.goalOption,
      goalBodyFat: data.goalBodyFat,
      goalExtraMuscle: data.goalExtraMuscle,
      tapeWeight: data.tapeWeight,
      phases: data.phases,
    };

    let calculatedTargets: Targets;
    try {
      calculatedTargets = computeNutritionTargets(
        buildNutritionInputs(finalData),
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
    track("onboarding_completed", {
      goal: finalData.goal,
      dietary_preference: finalData.dietaryPreference ?? "unset",
      training_focus: finalData.trainingFocus ?? "unset",
    });

    if (router.canDismiss()) router.dismissAll();
    // The plan was just revealed: the best moment to offer the free trial.
    // Not while everything is free (the server's FREE_FOR_ALL).
    const status = getSubscriptionStatus();
    const showPaywall = isPurchasingAvailable() && !status?.isPro && !status?.freeForAll;
    router.replace((showPaywall ? "/app/paywall?source=onboarding" : "/app/(tabs)") as Href);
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

  // One event per step actually shown (skipped steps flash by and don't count),
  // so the onboarding funnel in PostHog shows where people drop off.
  const trackedStepRef = useRef<string | null>(null);
  useEffect(() => {
    if (!currentStep || currentStep.skip(context)) return;
    const name = currentStep.screen.key ?? `step-${step}`;
    if (trackedStepRef.current === name) return;
    trackedStepRef.current = name;
    track("onboarding_step_viewed", { step: name, index: step, total: sectionSteps.length });
  }, [context, currentStep, step, sectionSteps.length]);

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
        {isFirstStep ? (
          <Button
            variant="text"
            size="sm"
            onPress={() => {
              router.push("/sign-in" as Href);
            }}
          >
            {t("account.haveAccount")}
          </Button>
        ) : null}
      </Animated.View>
    </OnboardingSectionLayout>
  );
}

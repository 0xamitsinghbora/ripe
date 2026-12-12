import { useCallback, useEffect, useRef, useState } from "react";
import { track } from "@/lib/analytics";
import { useOnboardingContext } from "@/context/OnboardingContext";
import { planSteps, revealStep, type OnboardingStepType } from "./planSteps";
import OnboardingWelcome from "./steps/basics/OnboardingWelcome";
import { Href, useRouter } from "expo-router";
import Button from "@/components/ui/Button";
import { minTouch } from "@/lib/ui/tokens";
import OnboardingSectionLayout from "./OnboardingSectionLayout";
import OnboardingStepLayout from "./OnboardingStepLayout";
import { OnboardingAdvanceProvider } from "./OnboardingAdvance";
import Animated, {
  EntryAnimationsValues,
  ExitAnimationsValues,
  LayoutAnimation,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { BackHandler, Platform } from "react-native";
import { completeOnboarding as saveOnboarding } from "@/lib/db/repositories/profileRepository";
import { getMotivations, type ProfileData, type Targets } from "@/lib/db/types";
import { useTranslation } from "@/lib/i18n";
import { hidesUpsells } from "@/lib/body/safety";
import { detectUserCountry } from "@/lib/units/countries";
import buildNutritionInputs, { plannedWorkouts } from "@/lib/nutrition/buildNutritionInputs";
import computeNutritionTargets from "@/lib/nutrition/computeNutritionTargets";
import {
  getSubscriptionStatus,
  isPurchasingAvailable,
} from "@/lib/subscription/subscription";

type OnboardingSectionType = {
  name: string;
  steps: OnboardingStepType[];
};

const sections: OnboardingSectionType[] = [
  {
    name: "Quick Setup",
    steps: [
      {
        screen: <OnboardingWelcome key="welcome" />,
        completed: () => true,
        skip: () => false,
        // Nothing has been asked yet, so no progress to show.
        showHeader: false,
        scrollView: true,
        nextLabelKey: "welcome.start",
      },
      ...planSteps,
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
  const isNextDisabled =
    !isCurrentStepComplete || context.hasInvalidInput || isCompletingOnboarding;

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
        (data.measurementSystem as
          ProfileData["measurementSystem"] | undefined) ??
        detected.measurementSystem,
      sex: data.sex ?? "male",
      birthDate: data.birthDate,
      height: data.height,
      weight: data.weight,
      activityLevel: data.activityLevel ?? "moderately_active",
      dailyMovement: data.dailyMovement,
      goal: data.goal ?? "maintain",
      targetWeight: data.targetWeight,
      targetBodyFat: data.targetBodyFat,
      targetMuscle: data.targetMuscle,
      weightChangeRate: data.weightChangeRate,
      resistanceTrainingExperience:
        data.resistanceTrainingExperience ?? "beginner",
      // The workout plan's days: from the exercise answer, not the effort alone (ISS-030).
      weeklyWorkouts:
        data.weeklyWorkouts ??
        plannedWorkouts({ activityLevel: data.activityLevel ?? "moderately_active", pace: data.pace }),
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
      motivations: getMotivations(data),
      eventDate: data.eventDate,
      weighedAt: data.weighedAt,
      safety: data.safety,
      goalOption: data.goalOption,
      pace: data.pace,
      goalBodyFat: data.goalBodyFat,
      goalExtraMuscle: data.goalExtraMuscle,
      tapeWeight: data.tapeWeight,
      phases: data.phases,
    };

    const now = Date.now();
    const withStart: ProfileData = {
      ...finalData,
      phaseStartedAt: now,
      adaptationStartedAt: finalData.adaptationStartedAt ?? now,
    };

    let calculatedTargets: Targets;
    try {
      calculatedTargets = computeNutritionTargets(
        buildNutritionInputs(withStart, now),
      );
    } catch {
      calculatedTargets = {
        calories: 2200,
        protein: 150,
        carbs: 220,
        fat: 70,
      };
    }

    saveOnboarding({ data: withStart, targets: calculatedTargets });
    track("onboarding_completed", {
      goal: finalData.goal,
      dietary_preference: finalData.dietaryPreference ?? "unset",
      training_focus: finalData.trainingFocus ?? "unset",
    });

    if (router.canDismiss()) router.dismissAll();
    // The plan was just revealed: the best moment to offer the free trial.
    // Not while everything is free (the server's FREE_FOR_ALL), and never
    // behind an eating-disorder or maternal safety gate.
    const status = getSubscriptionStatus();
    const showPaywall =
      isPurchasingAvailable() && !status?.isPro && !status?.freeForAll && !hidesUpsells(finalData);
    router.replace(
      (showPaywall ? "/app/paywall?source=onboarding" : "/app/(tabs)") as Href,
    );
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

  // Steps that move on by themselves call the latest handleNext, which sees
  // the pick they just saved.
  const handleNextRef = useRef(handleNext);
  handleNextRef.current = handleNext;
  const advance = useCallback(() => {
    handleNextRef.current();
  }, []);

  const isAndroid = Platform.OS === "android";
  // Android back goes to the previous step. Onboarding is the root screen, so
  // there is nothing for navigation to pop: without this, back closes the app.
  const handleBackRef = useRef(handleBack);
  handleBackRef.current = handleBack;
  useEffect(() => {
    if (!isAndroid || isFirstStep) return;
    const subscription = BackHandler.addEventListener(
      "hardwareBackPress",
      () => {
        handleBackRef.current();
        return true;
      },
    );
    return () => {
      subscription.remove();
    };
  }, [isAndroid, isFirstStep]);

  // One event per step actually shown (skipped steps flash by and don't count),
  // so the onboarding funnel in PostHog shows where people drop off.
  const trackedStepRef = useRef<string | null>(null);
  useEffect(() => {
    if (!currentStep || currentStep.skip(context)) return;
    const name = currentStep.screen.key ?? `step-${step}`;
    if (trackedStepRef.current === name) return;
    trackedStepRef.current = name;
    track("onboarding_step_viewed", {
      step: name,
      index: step,
      total: sectionSteps.length,
    });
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
    <OnboardingAdvanceProvider value={advance}>
      <OnboardingSectionLayout
        onNext={handleNext}
        isNextDisabled={isNextDisabled}
        nextButtonText={
          currentStep?.nextLabelKey
            ? t(currentStep.nextLabelKey)
            : isLastStepOfLastSection
              ? t("onboarding.getStarted")
              : t("common.next")
        }
        hideNext={currentStep?.hideNext}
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
            onBack={isFirstStep ? undefined : handleBack}
          >
            {currentStep?.screen}
          </OnboardingStepLayout>
          {isFirstStep ? (
            <Button
              variant="text"
              size="sm"
              // The text variant sizes to its text (~21dp): make the whole
              // row a 48dp target.
              style={{ minHeight: minTouch, alignSelf: "center", paddingHorizontal: 16 }}
              hitSlop={0}
              onPress={() => {
                router.push("/sign-in" as Href);
              }}
            >
              {t("account.haveAccount")}
            </Button>
          ) : null}
        </Animated.View>
      </OnboardingSectionLayout>
    </OnboardingAdvanceProvider>
  );
}

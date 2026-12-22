import { useCallback, useEffect, useRef, useState } from "react";
import { useOnboardingContext } from "@/context/OnboardingContext";
import { isAnalyticsOptedOut, trackEvent } from "@/lib/analytics";
import { planSteps, resolveStep, revealStep, type OnboardingStepType } from "./planSteps";
import OnboardingConsent, { ConsentFooter } from "./steps/basics/OnboardingConsent";
import OnboardingWelcome, { HaveAccountButton } from "./steps/basics/OnboardingWelcome";
import OnboardingReminders, { RemindersFooter } from "./steps/end/OnboardingReminders";
import OnboardingSave, { NotNowFooter } from "./steps/end/OnboardingSave";
import { isSignedIn } from "@/lib/auth/authClient";
import { sectionForStep } from "@/lib/onboarding/sections";
import { useRouter } from "expo-router";
import OnboardingSectionLayout from "./OnboardingSectionLayout";
import OnboardingStepLayout from "./OnboardingStepLayout";
import { OnboardingAdvanceProvider, OnboardingStepBackProvider } from "./OnboardingAdvance";
import Animated from "react-native-reanimated";
import { useWizardSlide } from "@/lib/ui/wizardMotion";
import { BackHandler, Platform } from "react-native";
import { completeOnboarding as saveOnboarding } from "@/lib/db/repositories/profileRepository";
import { maternityOf, type ProfileData, type Targets } from "@/shared/domain";
import { detectUserCountry } from "@/lib/units/countries";
import buildNutritionInputs, { plannedWorkouts } from "@/shared/nutrition/buildNutritionInputs";
import computeNutritionTargets from "@/shared/nutrition/computeNutritionTargets";
import { stepProgress } from "@/lib/onboarding/stepProgress";

const steps: OnboardingStepType[] = [
  {
    screen: <OnboardingWelcome key="welcome" />,
    completed: () => true,
    skip: () => false,
    // Nothing has been asked yet, so no progress to show.
    showHeader: false,
    scrollView: true,
    nextLabel: "Get started",
    below: <HaveAccountButton />,
  },
  {
    // Before the first health question. Only "I agree" moves on.
    screen: <OnboardingConsent key="consent" />,
    completed: ({ data }) => data.healthConsentAt !== undefined,
    skip: () => false,
    showHeader: true,
    scrollView: true,
    footer: <ConsentFooter />,
  },
  ...planSteps,
  revealStep,
  {
    screen: <OnboardingReminders key="reminders" />,
    completed: () => true,
    skip: () => false,
    showHeader: true,
    scrollView: true,
    footer: <RemindersFooter />,
  },
  {
    screen: <OnboardingSave key="save" />,
    completed: () => true,
    skip: () => isSignedIn(),
    showHeader: true,
    scrollView: true,
    footer: <NotNowFooter />,
  },
];

export default function Onboarding() {
  const context = useOnboardingContext();
  const { data } = context;
  const router = useRouter();
  const {
    setDirection: setTransitionDirection,
    entering: enteringAnimation,
    exiting: exitingAnimation,
  } = useWizardSlide();

  const [step, setStep] = useState(0);
  const startedTrackedRef = useRef(false);

  const [isCompletingOnboarding, setIsCompletingOnboarding] = useState(false);

  useEffect(() => {
    // The first steps come before the question, so most people start at the third.
    if (!startedTrackedRef.current && !isAnalyticsOptedOut()) {
      startedTrackedRef.current = true;
      trackEvent("onboarding_started", { step_count: steps.length });
    }
    trackEvent("onboarding_step_viewed", { step_index: step });
  }, [step]);

  const currentStep = steps.at(step);
  const isCurrentStepComplete = currentStep?.completed(context) ?? true;
  const isNextDisabled =
    !isCurrentStepComplete || context.hasInvalidInput || isCompletingOnboarding;

  const isLastStep = step === steps.length - 1;
  const isFirstStep = step === 0;

  const handleCompleteOnboarding = useCallback(() => {
    if (isCompletingOnboarding) return;

    setIsCompletingOnboarding(true);

    const detected = detectUserCountry();
    const finalData: ProfileData = {
      country: data.country ?? detected.code,
      measurementSystem: data.measurementSystem,
      sex: data.sex ?? "male",
      birthDate: data.birthDate,
      height: data.height,
      weight: data.weight,
      activityLevel: data.activityLevel ?? "moderately_active",
      dailyMovement: data.dailyMovement,
      goal: data.goal ?? "maintain",
      targetWeight: data.targetWeight,
      targetBodyFat: data.targetBodyFat,
      weightChangeRate: data.weightChangeRate,
      resistanceTrainingExperience:
        data.resistanceTrainingExperience ?? "beginner",
      // The workout plan's days: from the exercise answer, not the effort alone.
      weeklyWorkouts:
        data.weeklyWorkouts ??
        plannedWorkouts({ activityLevel: data.activityLevel ?? "moderately_active", pace: data.pace }),
      trainingFocus: data.trainingFocus ?? (data.goal === "lose" ? "fitness" : "hypertrophy"),
      dietaryPreference: data.dietaryPreference ?? "none",
      allergies: data.allergies ?? ["none"],
      monthlyBudget: data.monthlyBudget ?? "moderate",
      neck: data.neck,
      waist: data.waist,
      hip: data.hip,
      look: data.look,
      trouser: data.trouser,
      pushups: data.pushups,
      injuries: data.injuries,
      motivations: data.motivations ?? [],
      eventDate: data.eventDate,
      weighedAt: data.weighedAt,
      healthConsentAt: data.healthConsentAt,
      goalOption: data.goalOption,
      lifestyleConditions: data.lifestyleConditions,
      skinConcerns: data.skinConcerns,
      maternity: maternityOf(data),
      weekendBanking: data.weekendBanking,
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
    trackEvent("onboarding_completed", {
      goal: withStart.goal,
      diet: withStart.dietaryPreference ?? "none",
      country: withStart.country,
      measurement_system: withStart.measurementSystem,
      activity_level: withStart.activityLevel,
      weekly_workouts: withStart.weeklyWorkouts,
      target_calories: Math.round(calculatedTargets.calories),
      target_protein_g: Math.round(calculatedTargets.protein),
    });

    if (router.canDismiss()) router.dismissAll();
    router.replace("/app/(tabs)");
  }, [isCompletingOnboarding, data, router]);

  const progress = stepProgress(
    steps.map((s) => s.skip(context)),
    step,
  );

  const handleNext = useCallback(() => {
    if (isNextDisabled) return;

    setTransitionDirection(1);

    let nextStep = step;
    let found = false;

    while (!found) {
      nextStep++;
      if (nextStep >= steps.length) {
        handleCompleteOnboarding();
        return;
      }

      if (!steps.at(nextStep)?.skip(context)) {
        found = true;
      }
    }

    setStep(nextStep);
  }, [
    isNextDisabled,
    step,
    context,
    setTransitionDirection,
    handleCompleteOnboarding,
  ]);

  const handleBack = () => {
    setTransitionDirection(-1);

    let nextStep = step;
    do {
      nextStep -= 1;
      if (nextStep < 0) {
        if (router.canGoBack()) {
          router.back();
        }
        return;
      }
    } while (steps.at(nextStep)?.skip(context));

    setStep(nextStep);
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
  const stepBack = useCallback(() => {
    handleBackRef.current();
  }, []);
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

  // Not on the last step: signing in there makes it one to skip, and the step
  // itself decides what follows (a restored backup must not be saved over).
  useEffect(() => {
    if (!isLastStep && currentStep?.skip(context)) {
      handleNext();
    }
  }, [context, currentStep, handleNext, isLastStep]);

  return (
    <OnboardingAdvanceProvider value={advance}>
      <OnboardingStepBackProvider value={stepBack}>
      <OnboardingSectionLayout
        onNext={handleNext}
        isNextDisabled={isNextDisabled}
        nextButtonText={currentStep ? resolveStep(currentStep.nextLabel, context) : undefined}
        hideNext={currentStep ? resolveStep(currentStep.hideNext, context) : undefined}
        above={currentStep?.above}
        below={currentStep ? resolveStep(currentStep.below, context) : undefined}
        footer={currentStep?.footer}
      >
        <Animated.View
          key={`step-${step}`}
          style={{ flex: 1 }}
          entering={enteringAnimation}
          exiting={isAndroid ? undefined : exitingAnimation}
        >
          <OnboardingStepLayout
            numSteps={progress.total}
            currentStep={progress.position}
            section={sectionForStep(currentStep?.screen.key) ?? null}
            showHeader={currentStep?.showHeader ?? true}
            scrollView={currentStep?.scrollView ?? true}
            onBack={isFirstStep ? undefined : handleBack}
          >
            {currentStep?.screen}
          </OnboardingStepLayout>
        </Animated.View>
      </OnboardingSectionLayout>
      </OnboardingStepBackProvider>
    </OnboardingAdvanceProvider>
  );
}

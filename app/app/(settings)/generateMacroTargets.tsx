import { planSteps, resolveStep, revealStep, type OnboardingStepType } from "@/components/onboarding/planSteps";
import OnboardingSectionLayout from "@/components/onboarding/OnboardingSectionLayout";
import OnboardingStepLayout from "@/components/onboarding/OnboardingStepLayout";
import OnboardingStep from "@/components/onboarding/OnboardingStep";
import {
  OnboardingAdvanceProvider,
  OnboardingStepBackProvider,
  useAdvanceAfterPick,
} from "@/components/onboarding/OnboardingAdvance";
import { PlanRevealKind } from "@/components/onboarding/steps/end/OnboardingPlan";
import Select from "@/components/ui/Select";
import { Toast } from "@/components/ui/Toast";
import buildNutritionInputs from "@/shared/nutrition/buildNutritionInputs";
import computeNutritionTargets from "@/shared/nutrition/computeNutritionTargets";
import {
  useOnboardingContext,
  isOnboardingDataComplete,
} from "@/context/OnboardingContext";
import { useProfile } from "@/lib/db/hooks";
import { completeOnboarding as saveOnboarding } from "@/lib/db/repositories/profileRepository";
import { usePreventRemove } from "@react-navigation/native";
import { useRouter } from "expo-router";
import safeGoBack from "@/lib/ui/safeGoBack";
import { ActivityIcon, HeartPulseIcon, RulerIcon, TargetIcon } from "lucide-react-native";
import { useCallback, useEffect, useRef, useState } from "react";
import Animated from "react-native-reanimated";
import { useWizardSlide } from "@/lib/ui/wizardMotion";

/** What someone with a plan can change; each opens only the steps it needs. */
type Topic = "goal" | "activity" | "measurements" | "health";

const stepByKey = (key: string): OnboardingStepType => {
  const found = planSteps.find((s) => s.screen.key === key);
  if (!found) throw new Error(`No plan step "${key}"`);
  return found;
};

/**
 * Every topic ends on the goal (its options and timings depend on the rest)
 * and the plan. Sex, motivation, birth year and height don't change, so they
 * aren't asked again.
 */
const TOPIC_STEPS: Record<Topic, OnboardingStepType[]> = {
  goal: [stepByKey("goal"), revealStep],
  activity: [stepByKey("activity-level"), stepByKey("daily-movement"), stepByKey("goal"), revealStep],
  measurements: [stepByKey("weight"), stepByKey("waist"), stepByKey("look"), stepByKey("goal"), revealStep],
  health: [stepByKey("safety"), stepByKey("goal"), revealStep],
};

function ChooseTopic({ onChoose }: { onChoose: (topic: Topic) => void }) {
  const advance = useAdvanceAfterPick();
  const [picked, setPicked] = useState<Topic | undefined>();
  return (
    <OnboardingStep
      title="What do you want to change?"
      description="We'll update your plan from there."
    >
      <Select
        options={[
          { name: "goal", label: "My goal", description: "Pick a different body, or change how fast you go", Icon: TargetIcon },
          {
            name: "activity",
            label: "How active I am",
            description: "Your activity changes your calories",
            Icon: ActivityIcon,
          },
          {
            name: "measurements",
            label: "My weight and size",
            description: "Weight, waist and how you look now",
            Icon: RulerIcon,
          },
          {
            name: "health",
            label: "My health",
            description: "Pregnancy, breastfeeding, PCOS, thyroid or prediabetes",
            Icon: HeartPulseIcon,
          },
        ]}
        selectedOptions={picked ? [picked] : []}
        onSelectOption={(name) => {
          setPicked(name as Topic);
          onChoose(name as Topic);
          advance();
        }}
      />
    </OnboardingStep>
  );
}

export default function GenerateMacroTargetsScreen() {
  const profile = useProfile();
  const context = useOnboardingContext();
  const { data, setData, markAllPicked } = context;
  const router = useRouter();
  const {
    setDirection: setTransitionDirection,
    entering: enteringAnimation,
    exiting: exitingAnimation,
  } = useWizardSlide();
  const isDone = useRef(false);

  // Step 0 is the topic chooser; the topic's steps follow it.
  const [topic, setTopic] = useState<Topic>("goal");
  const [step, setStep] = useState(0);
  const chooser: OnboardingStepType = {
    screen: <ChooseTopic key="choose" onChoose={setTopic} />,
    completed: () => true,
    skip: () => false,
    hideNext: true,
    showHeader: true,
    scrollView: true,
  };
  const steps = [chooser, ...TOPIC_STEPS[topic]];

  const [isUpdatingTargets, setIsUpdatingTargets] = useState(false);

  const currentStep = steps.at(step);
  const isCurrentStepComplete = currentStep?.completed(context) ?? true;
  const isNextDisabled = !isCurrentStepComplete || context.hasInvalidInput || isUpdatingTargets;

  const handleUpdateTargets = () => {
    if (isUpdatingTargets) return;
    // Checked first: setting the flag before this left Save disabled for good
    // when something was missing.
    if (!isOnboardingDataComplete(data)) {
      Toast.show({ text: "Some of your details are missing. Go back and answer each step.", variant: "error" });
      return;
    }

    isDone.current = true;
    setIsUpdatingTargets(true);
    const now = Date.now();
    const withAdaptation: typeof data = {
      ...data,
      adaptationStartedAt: data.adaptationStartedAt ?? data.phaseStartedAt ?? now,
    };
    saveOnboarding({
      data: withAdaptation,
      targets: computeNutritionTargets(buildNutritionInputs(withAdaptation, now)),
    });

    router.dismissTo("/app");
  };

  // The latest steps are read through a ref: the chooser sets the topic and
  // moves on in the same tap, before this render's `steps` know about it.
  const topicRef = useRef(topic);
  topicRef.current = topic;

  const handleNext = () => {
    if (isNextDisabled) return;

    setTransitionDirection(1);
    const flow = [chooser, ...TOPIC_STEPS[topicRef.current]];

    let nextStep = step;
    do {
      nextStep += 1;
      if (nextStep >= flow.length) {
        handleUpdateTargets();
        return;
      }
    } while (flow.at(nextStep)?.skip(context));

    setStep(nextStep);
  };

  const handleBack = () => {
    setTransitionDirection(-1);

    let nextStep = step;
    do {
      nextStep -= 1;
      if (nextStep < 0) {
        safeGoBack(router);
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

  const handleBackRef = useRef(handleBack);
  handleBackRef.current = handleBack;
  const stepBack = useCallback(() => {
    handleBackRef.current();
  }, []);

  const isFirstStep = step === 0;
  const isAndroid = process.env.EXPO_OS === "android";
  usePreventRemove(!isFirstStep && isAndroid && !isDone.current, () => {
    handleBack();
  });

  useEffect(() => {
    if (profile.data) {
      // Replaced, not merged: fields the saved profile no longer has (a
      // cleared waist, say) must not survive from the previous state.
      setData({ ...profile.data });
      markAllPicked();
    }
  }, [profile, setData, markAllPicked]);

  return (
    <PlanRevealKind.Provider value="updated">
      <OnboardingAdvanceProvider value={advance}>
        <OnboardingStepBackProvider value={stepBack}>
        <OnboardingSectionLayout
          onNext={handleNext}
          isNextDisabled={isNextDisabled}
          nextButtonText={
            step === steps.length - 1 ? "Save" : undefined
          }
          hideNext={currentStep ? resolveStep(currentStep.hideNext, context) : undefined}
          above={currentStep?.above}
          below={currentStep ? resolveStep(currentStep.below, context) : undefined}
        >
          <Animated.View
            // The chooser's key leaves the topic out: picking one changes the
            // topic, and a new key remounted the chooser, which cancelled its
            // advance timer, so it took two taps.
            key={step === 0 ? "step-choose" : `step-${topic}-${step}`}
            style={{ flex: 1 }}
            entering={enteringAnimation}
            // As in Onboarding.tsx: exit animations misbehave on Android.
            exiting={isAndroid ? undefined : exitingAnimation}
          >
            <OnboardingStepLayout
              numSteps={steps.length}
              currentStep={step}
              showHeader={currentStep?.showHeader ?? true}
              scrollView={currentStep?.scrollView ?? true}
              // The first step goes back too: this flow is opened from settings.
              onBack={handleBack}
            >
              {currentStep?.screen}
            </OnboardingStepLayout>
          </Animated.View>
        </OnboardingSectionLayout>
        </OnboardingStepBackProvider>
      </OnboardingAdvanceProvider>
    </PlanRevealKind.Provider>
  );
}

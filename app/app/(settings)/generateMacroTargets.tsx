import { planSteps, revealStep, type OnboardingStepType } from "@/components/onboarding/planSteps";
import OnboardingSectionLayout from "@/components/onboarding/OnboardingSectionLayout";
import OnboardingStepLayout from "@/components/onboarding/OnboardingStepLayout";
import OnboardingStep from "@/components/onboarding/OnboardingStep";
import {
  OnboardingAdvanceProvider,
  useAdvanceAfterPick,
} from "@/components/onboarding/OnboardingAdvance";
import { PlanRevealKind } from "@/components/onboarding/steps/end/OnboardingPlan";
import Select from "@/components/ui/Select";
import { Toast } from "@/components/ui/Toast";
import buildNutritionInputs from "@/lib/nutrition/buildNutritionInputs";
import computeNutritionTargets from "@/lib/nutrition/computeNutritionTargets";
import {
  useOnboardingContext,
  isOnboardingDataComplete,
} from "@/context/OnboardingContext";
import { useProfile } from "@/lib/db/hooks";
import { completeOnboarding as saveOnboarding } from "@/lib/db/repositories/profileRepository";
import { usePreventRemove } from "@react-navigation/native";
import { Href, useRouter } from "expo-router";
import { ActivityIcon, HeartPulseIcon, RulerIcon, TargetIcon } from "lucide-react-native";
import { useCallback, useEffect, useRef, useState } from "react";
import Animated, {
  EntryAnimationsValues,
  ExitAnimationsValues,
  LayoutAnimation,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { useTranslation } from "@/lib/i18n";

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
  const { t } = useTranslation();
  const advance = useAdvanceAfterPick();
  const [picked, setPicked] = useState<Topic | undefined>();
  return (
    <OnboardingStep
      title={t("macroTargets.chooseTitle")}
      description={t("macroTargets.chooseDescription")}
      inputLow
    >
      <Select
        options={[
          { name: "goal", label: t("macroTargets.goal"), description: t("macroTargets.goalDesc"), Icon: TargetIcon },
          {
            name: "activity",
            label: t("macroTargets.activity"),
            description: t("macroTargets.activityDesc"),
            Icon: ActivityIcon,
          },
          {
            name: "measurements",
            label: t("macroTargets.measurements"),
            description: t("macroTargets.measurementsDesc"),
            Icon: RulerIcon,
          },
          {
            name: "health",
            label: t("macroTargets.health"),
            description: t("macroTargets.healthDesc"),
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
  const { t } = useTranslation();
  const profile = useProfile();
  const context = useOnboardingContext();
  const { data, setData, markAllPicked } = context;
  const router = useRouter();
  const transitionDirection = useSharedValue<-1 | 0 | 1>(0);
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
      Toast.show({ text: t("macroTargets.incomplete"), variant: "error" });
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

    transitionDirection.value = 1;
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
    transitionDirection.value = -1;

    let nextStep = step;
    do {
      nextStep -= 1;
      if (nextStep < 0) {
        if (router.canGoBack()) {
          router.back();
        } else {
          router.replace("/app" as Href);
        }
        return;
      }
    } while (steps.at(nextStep)?.skip(context));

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
        <OnboardingSectionLayout
          onNext={handleNext}
          isNextDisabled={isNextDisabled}
          nextButtonText={
            step === steps.length - 1 ? t("common.save") : undefined
          }
          hideNext={currentStep?.hideNext}
        >
          <Animated.View
            // The chooser's key leaves the topic out: picking one changes the
            // topic, and a new key remounted the chooser, which cancelled its
            // advance timer, so it took two taps (ISS-001).
            key={step === 0 ? "step-choose" : `step-${topic}-${step}`}
            style={{ flex: 1 }}
            entering={enteringAnimation}
            // As in Onboarding.tsx: exit animations misbehave on Android.
            exiting={isAndroid ? undefined : exitingAnimation}
          >
            <OnboardingStepLayout
              sectionName={t("macroTargets.title")}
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
      </OnboardingAdvanceProvider>
    </PlanRevealKind.Provider>
  );
}

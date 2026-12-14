import { useEffect, useRef, useState } from "react";
import { BackHandler } from "react-native";
import { type Href, useRouter } from "expo-router";
import { ADVANCE_DELAY_MS } from "@/components/onboarding/OnboardingAdvance";
import { useWizardSlide } from "@/lib/ui/wizardMotion";

/** A regenerate opens on a summary of the last answers instead of walking every step. */
export const WIZARD_SUMMARY_STEP = -1;

type Options = {
  startOnSummary: boolean;
  lastStep: number;
  fallbackHref: Href;
  onFinish: () => void;
};

/**
 * Shared step/summary/auto-advance/back-button state machine for the meal and
 * workout plan generation wizards.
 */
export function usePlanWizard({ startOnSummary, lastStep, fallbackHref, onFinish }: Options) {
  const router = useRouter();
  const {
    setDirection: setTransitionDirection,
    entering: enteringAnimation,
    exiting: exitingAnimation,
  } = useWizardSlide();

  const [step, setStep] = useState(() => (startOnSummary ? WIZARD_SUMMARY_STEP : 0));
  const [fromSummary, setFromSummary] = useState(false);

  const openStep = (target: number) => {
    setTransitionDirection(1);
    setFromSummary(true);
    setStep(target);
  };

  const backToSummary = (direction: -1 | 1) => {
    setTransitionDirection(direction);
    setFromSummary(false);
    setStep(WIZARD_SUMMARY_STEP);
  };

  const onFinishRef = useRef(onFinish);
  onFinishRef.current = onFinish;

  const advanceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancelAdvance = () => {
    if (advanceTimer.current) clearTimeout(advanceTimer.current);
    advanceTimer.current = null;
  };
  useEffect(() => cancelAdvance, []);

  const handleNext = () => {
    if (step === WIZARD_SUMMARY_STEP || (step === lastStep && !fromSummary)) {
      onFinishRef.current();
      return;
    }
    if (fromSummary) {
      backToSummary(1);
      return;
    }
    setTransitionDirection(1);
    setStep((prev) => prev + 1);
  };

  const handleNextRef = useRef(handleNext);
  handleNextRef.current = handleNext;

  const pickThenAdvance = () => {
    cancelAdvance();
    advanceTimer.current = setTimeout(() => {
      advanceTimer.current = null;
      handleNextRef.current();
    }, ADVANCE_DELAY_MS);
  };

  const handleBack = () => {
    cancelAdvance();
    if (fromSummary) {
      backToSummary(-1);
      return;
    }
    if (step === 0 || step === WIZARD_SUMMARY_STEP) {
      if (router.canGoBack()) router.back();
      else router.replace(fallbackHref);
      return;
    }
    setTransitionDirection(-1);
    setStep((prev) => prev - 1);
  };

  const handleBackRef = useRef(handleBack);
  handleBackRef.current = handleBack;
  useEffect(() => {
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      handleBackRef.current();
      return true;
    });
    return () => {
      subscription.remove();
    };
  }, []);

  return {
    step,
    fromSummary,
    openStep,
    handleNext,
    handleBack,
    pickThenAdvance,
    cancelAdvance,
    enteringAnimation,
    exitingAnimation,
  };
}

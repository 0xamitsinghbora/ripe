import { StyleSheet } from "react-native";
import Animated from "react-native-reanimated";
import SetupBudget from "@/components/mealPlan/setup/SetupBudget";
import SetupFood from "@/components/mealPlan/setup/SetupFood";
import SetupKitchen from "@/components/mealPlan/setup/SetupKitchen";
import SetupMeals from "@/components/mealPlan/setup/SetupMeals";
import SetupSummary from "@/components/mealPlan/setup/SetupSummary";
import OnboardingSectionLayout from "@/components/onboarding/OnboardingSectionLayout";
import OnboardingStepLayout from "@/components/onboarding/OnboardingStepLayout";
import usePlanSetup from "@/lib/mealPlan/usePlanSetup";
import { usePlanWizard, WIZARD_SUMMARY_STEP } from "@/lib/plans/usePlanWizard";

const STEPS = [SetupMeals, SetupFood, SetupKitchen, SetupBudget];
const FOOD_STEP = 1;
const LAST_STEP = STEPS.length - 1;

/** Plan setup (FD-02 to FD-05): four questions, or a summary of them when there is a plan already. */
export default function GenerateMealPlanScreen() {
  const setup = usePlanSetup();
  const { step, fromSummary, openStep, handleNext, handleBack, enteringAnimation, exitingAnimation } = usePlanWizard({
    startOnSummary: setup.startsOnSummary,
    lastStep: LAST_STEP,
    fallbackHref: "/app/(tabs)/diet",
    onFinish: setup.start,
  });
  const isSummary = step === WIZARD_SUMMARY_STEP;
  const isFinish = isSummary || (step === LAST_STEP && !fromSummary);
  const Step = STEPS[step];

  return (
    <OnboardingSectionLayout
      onNext={handleNext}
      isNextDisabled={step === FOOD_STEP && setup.answers.diet === undefined}
      nextButtonText={isFinish ? "Make my plan" : fromSummary ? "Done" : "Continue"}
    >
      <Animated.View key={step} style={styles.step} entering={enteringAnimation} exiting={exitingAnimation}>
        <OnboardingStepLayout
          numSteps={STEPS.length}
          currentStep={step}
          section={isSummary ? null : undefined}
          showHeader
          scrollView
          keyboardShouldPersistTaps="handled"
          onBack={handleBack}
        >
          {isSummary ? <SetupSummary setup={setup} onOpen={openStep} /> : <Step setup={setup} />}
        </OnboardingStepLayout>
      </Animated.View>
    </OnboardingSectionLayout>
  );
}

const styles = StyleSheet.create({ step: { flex: 1 } });

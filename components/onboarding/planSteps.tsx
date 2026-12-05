import type { OnboardingContextValue } from "@/context/OnboardingContext";
import { getCurrentLook } from "@/lib/body/assessBody";
import { isProtected } from "@/lib/body/safety";
import { UNDERWEIGHT_BMI } from "@/lib/nutrition/bodyProjection";
import OnboardingActivityLevel from "./steps/basics/OnboardingActivityLevel";
import OnboardingBirthDate from "./steps/basics/OnboardingBirthDate";
import OnboardingBody from "./steps/basics/OnboardingBody";
import OnboardingLook from "./steps/basics/OnboardingLook";
import OnboardingMotivation from "./steps/basics/OnboardingMotivation";
import OnboardingPushups from "./steps/basics/OnboardingPushups";
import OnboardingSafety from "./steps/basics/OnboardingSafety";
import OnboardingSex from "./steps/basics/OnboardingSex";
import OnboardingWaist from "./steps/basics/OnboardingWaist";
import OnboardingCreatingPlan from "./steps/end/OnboardingCreatingPlan";
import OnboardingTwinGoal from "./steps/goal/OnboardingTwinGoal";

export type OnboardingStepType = {
  screen: React.ReactElement;
  completed: (context: OnboardingContextValue) => boolean;
  skip: (context: OnboardingContextValue) => boolean;
  showHeader: boolean;
  scrollView: boolean;
  isFullScreen?: boolean;
};

/** Everything the plan is made from; onboarding and "change my goal" share it. */
export const planSteps: OnboardingStepType[] = [
  {
    screen: <OnboardingSex key="sex" />,
    completed: ({ data }) => data.sex !== undefined,
    skip: () => false,
    showHeader: true,
    scrollView: true,
  },
  {
    screen: <OnboardingMotivation key="motivation" />,
    completed: ({ data }) => data.motivation !== undefined,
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
    screen: <OnboardingSafety key="safety" />,
    completed: ({ data }) =>
      data.safety !== undefined && !(data.safety === "pregnant" && data.sex !== "female"),
    skip: () => false,
    showHeader: true,
    scrollView: true,
  },
  {
    screen: <OnboardingBody key="body" />,
    completed: () => true,
    skip: () => false,
    showHeader: true,
    scrollView: false,
  },
  {
    screen: <OnboardingWaist key="waist" />,
    // Optional: Next without a tap skips it.
    completed: () => true,
    skip: () => false,
    showHeader: true,
    scrollView: true,
  },
  {
    screen: <OnboardingActivityLevel key="activity-level" />,
    completed: ({ data }) => data.activityLevel !== undefined,
    skip: () => false,
    showHeader: true,
    scrollView: true,
  },
  {
    screen: <OnboardingPushups key="pushups" />,
    completed: ({ data }) => data.pushups !== undefined,
    skip: () => false,
    showHeader: true,
    scrollView: true,
  },
  {
    screen: <OnboardingLook key="look" />,
    completed: ({ data }) => getCurrentLook(data) !== undefined,
    // Every picture would be the same thin body.
    skip: ({ data }) => isProtected(data) || data.weight / data.height ** 2 < UNDERWEIGHT_BMI,
    showHeader: true,
    scrollView: true,
  },
  {
    screen: <OnboardingTwinGoal key="goal" />,
    completed: ({ data }) => data.goal !== undefined,
    skip: ({ data }) => isProtected(data),
    showHeader: true,
    scrollView: true,
  },
];

export const revealStep: OnboardingStepType = {
  screen: <OnboardingCreatingPlan key="creating-plan" />,
  completed: ({ hasCreatedPlan }) => hasCreatedPlan,
  skip: () => false,
  showHeader: true,
  scrollView: true,
};

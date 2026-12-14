import type { OnboardingContextValue } from "@/context/OnboardingContext";
import { getCurrentLook } from "@/lib/body/assessBody";
import { UNDERWEIGHT_BMI } from "@/lib/nutrition/bodyProjection";
import OnboardingActivityLevel from "./steps/basics/OnboardingActivityLevel";
import OnboardingBirthDate from "./steps/basics/OnboardingBirthDate";
import OnboardingBirthMonth from "./steps/basics/OnboardingBirthMonth";
import { isAdult, needsBirthMonth } from "@/lib/body/birthYear";
import OnboardingDailyMovement from "./steps/basics/OnboardingDailyMovement";
import OnboardingEventDate from "./steps/basics/OnboardingEventDate";
import OnboardingHeight from "./steps/basics/OnboardingHeight";
import OnboardingInjuries from "./steps/basics/OnboardingInjuries";
import OnboardingWeight from "./steps/basics/OnboardingWeight";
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
  /**
   * A single-choice step: tapping an option moves on by itself, so it has no
   * Next button. Going back to it and tapping again moves on again.
   */
  hideNext?: boolean;
  /** The bottom button's label, when it isn't "Next". */
  nextLabel?: string;
};

/** Everything the plan is made from; onboarding and "change my goal" share it. */
export const planSteps: OnboardingStepType[] = [
  {
    screen: <OnboardingSex key="sex" />,
    completed: ({ data }) => data.sex !== undefined,
    skip: () => false,
    hideNext: true,
    showHeader: true,
    scrollView: true,
  },
  {
    screen: <OnboardingMotivation key="motivation" />,
    // Pick as many as apply, then Next.
    completed: ({ data }) => (data.motivations?.length ?? 0) > 0,
    skip: () => false,
    showHeader: true,
    scrollView: true,
  },
  {
    screen: <OnboardingEventDate key="event-date" />,
    // Optional: "No fixed date yet" clears it and moves on.
    completed: () => true,
    skip: ({ data }) => !(data.motivations ?? []).includes("event"),
    showHeader: true,
    // A WheelPicker (a FlatList) inside a ScrollView sets off the
    // VirtualizedLists warning.
    scrollView: false,
  },
  {
    screen: <OnboardingBirthDate key="birth-date" />,
    // The step saves the centered year on mount, so Next accepts what is shown.
    completed: ({ picked }) => picked.birthYear === true,
    skip: () => false,
    showHeader: true,
    scrollView: false,
  },
  {
    screen: <OnboardingBirthMonth key="birth-month" />,
    // Only for the year that makes someone 18 this year; Next only once they are.
    completed: ({ data }) => isAdult(data.birthDate),
    skip: ({ data }) => !needsBirthMonth(new Date(data.birthDate).getFullYear()),
    showHeader: true,
    // A WheelPicker (a FlatList) inside a ScrollView sets off the VirtualizedLists warning.
    scrollView: false,
  },
  {
    screen: <OnboardingSafety key="safety" />,
    completed: () => true,
    skip: () => false,
    // "None of these" moves on by itself; conditions are ticked, then Next.
    showHeader: true,
    scrollView: true,
  },
  {
    screen: <OnboardingHeight key="height" />,
    completed: ({ picked }) => picked.height === true,
    skip: () => false,
    showHeader: true,
    scrollView: false,
  },
  {
    screen: <OnboardingWeight key="weight" />,
    completed: ({ picked }) => picked.weight === true,
    skip: () => false,
    showHeader: true,
    // Scrolls so the number pad never hides the typed weight.
    scrollView: true,
  },
  {
    screen: <OnboardingWaist key="waist" />,
    // Optional: "I'm not sure" clears it and moves on.
    completed: () => true,
    skip: () => false,
    showHeader: true,
    // A WheelPicker (a FlatList) inside a ScrollView sets off the
    // VirtualizedLists warning, and nothing here needs to scroll.
    scrollView: false,
  },
  {
    screen: <OnboardingActivityLevel key="activity-level" />,
    completed: ({ data }) => data.activityLevel !== undefined,
    skip: () => false,
    hideNext: true,
    showHeader: true,
    scrollView: true,
  },
  {
    screen: <OnboardingDailyMovement key="daily-movement" />,
    completed: ({ data }) => data.dailyMovement !== undefined,
    skip: () => false,
    hideNext: true,
    showHeader: true,
    scrollView: true,
  },
  {
    screen: <OnboardingPushups key="pushups" />,
    completed: ({ data }) => data.pushups !== undefined,
    skip: () => false,
    hideNext: true,
    showHeader: true,
    scrollView: true,
  },
  {
    screen: <OnboardingInjuries key="injuries" />,
    completed: ({ data }) => data.injuries !== undefined,
    skip: () => false,
    showHeader: true,
    scrollView: true,
  },
  {
    screen: <OnboardingLook key="look" />,
    completed: ({ data }) => getCurrentLook(data) !== undefined,
    // Every picture would be the same thin body.
    skip: ({ data }) => data.weight / data.height ** 2 < UNDERWEIGHT_BMI,
    hideNext: true,
    showHeader: true,
    scrollView: true,
  },
  {
    screen: <OnboardingTwinGoal key="goal" />,
    completed: ({ data }) => data.goal !== undefined,
    skip: () => false,
    // Tapping a body moves on, including the one already marked as chosen.
    hideNext: true,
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

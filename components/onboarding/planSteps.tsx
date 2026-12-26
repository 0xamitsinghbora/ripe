import { useOnboardingContext, type OnboardingContextValue } from "@/context/OnboardingContext";
import { getCurrentLook } from "@/shared/body/assessBody";
import { UNDERWEIGHT_BMI } from "@/shared/nutrition/bodyProjection";
import OnboardingActivityLevel from "./steps/basics/OnboardingActivityLevel";
import OnboardingBirthDate from "./steps/basics/OnboardingBirthDate";
import OnboardingBirthMonth from "./steps/basics/OnboardingBirthMonth";
import { isAdult, needsBirthMonth } from "@/lib/body/birthYear";
import OnboardingDailyMovement from "./steps/basics/OnboardingDailyMovement";
import OnboardingEventDate, { NoEventDateButton } from "./steps/basics/OnboardingEventDate";
import OnboardingHeight from "./steps/basics/OnboardingHeight";
import OnboardingInjuries from "./steps/basics/OnboardingInjuries";
import OnboardingWeight from "./steps/basics/OnboardingWeight";
import OnboardingLook from "./steps/basics/OnboardingLook";
import OnboardingMotivation from "./steps/basics/OnboardingMotivation";
import OnboardingPushups from "./steps/basics/OnboardingPushups";
import OnboardingSafety from "./steps/basics/OnboardingSafety";
import OnboardingSkin, { SkipSkinButton } from "./steps/basics/OnboardingSkin";
import OnboardingSex from "./steps/basics/OnboardingSex";
import OnboardingWaist, { SkipWaistButton } from "./steps/basics/OnboardingWaist";
import OnboardingCreatingPlan from "./steps/end/OnboardingCreatingPlan";
import OnboardingTwinGoal from "./steps/goal/OnboardingTwinGoal";
import Button from "@/components/ui/Button";
import { planTargets } from "@/lib/onboarding/planTargets";
import { maternityOf } from "@/shared/domain";
import { useStepBack } from "./OnboardingAdvance";
import { formatInteger } from "@/shared/math";

export type OnboardingStepType = {
  screen: React.ReactElement;
  completed: (context: OnboardingContextValue) => boolean;
  skip: (context: OnboardingContextValue) => boolean;
  showHeader: boolean;
  scrollView: boolean;
  /**
   * A single-choice step: tapping an option moves on by itself, so it has no
   * button. Going back to it and tapping again moves on again.
   */
  hideNext?: boolean | ((context: OnboardingContextValue) => boolean);
  /** The bottom button's label, when it isn't "Continue". */
  nextLabel?: string | ((context: OnboardingContextValue) => string);
  /** A second choice above the bottom button ("Skip for now"), or below it. */
  above?: React.ReactElement;
  below?: React.ReactElement | ((context: OnboardingContextValue) => React.ReactElement | null);
  /** Replaces the bottom button, when the step's own does more than move on. */
  footer?: React.ReactElement;
};

/** A field that is either a value or worked out from the answers. */
export function resolveStep<T>(field: T | ((context: OnboardingContextValue) => T), context: OnboardingContextValue): T {
  return typeof field === "function" ? (field as (context: OnboardingContextValue) => T)(context) : field;
}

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
    // Pick as many as apply, then Continue.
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
    // Uses WheelPicker (FlatList) columns, so the outer step does not wrap in a ScrollView.
    scrollView: false,
    above: <NoEventDateButton />,
  },
  {
    screen: <OnboardingBirthDate key="birth-date" />,
    // The starting year is saved on mount, so Continue accepts what is shown.
    completed: ({ picked }) => picked.birthYear === true,
    skip: () => false,
    showHeader: true,
    // A wheel again.
    scrollView: false,
  },
  {
    screen: <OnboardingBirthMonth key="birth-month" />,
    // Only for the year that makes someone 18 this year; Continue only once they are.
    completed: ({ data }) => isAdult(data.birthDate),
    skip: ({ data }) => !needsBirthMonth(new Date(data.birthDate).getFullYear()),
    showHeader: true,
    scrollView: true,
  },
  {
    screen: <OnboardingSafety key="safety" />,
    completed: () => true,
    skip: () => false,
    // "None of these" moves on by itself; conditions are ticked, then Continue.
    showHeader: true,
    scrollView: true,
  },
  {
    screen: <OnboardingSkin key="skin" />,
    // Optional: "None" saves [] and advances; "Skip" leaves it unset and moves on.
    completed: ({ data }) => (data.skinConcerns?.length ?? 0) > 0,
    skip: ({ data }) => !(data.motivations ?? []).includes("skin"),
    showHeader: true,
    scrollView: true,
    above: <SkipSkinButton />,
  },
  {
    screen: <OnboardingHeight key="height" />,
    completed: ({ picked }) => picked.height === true,
    skip: () => false,
    showHeader: true,
    scrollView: true,
  },
  {
    screen: <OnboardingWeight key="weight" />,
    completed: ({ picked }) => picked.weight === true,
    skip: () => false,
    showHeader: true,
    // Keep the title pinned above the auto-opened numeric keyboard on short phones.
    scrollView: false,
  },
  {
    screen: <OnboardingWaist key="waist" />,
    // Optional: "Skip for now" clears it and moves on. A waist says little while pregnant.
    completed: () => true,
    skip: ({ data }) => maternityOf(data) === "pregnant",
    showHeader: true,
    scrollView: true,
    above: <SkipWaistButton />,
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
    // A number to set, so it has a button; off until they have given one.
    completed: ({ data }) => data.pushups !== undefined,
    skip: () => false,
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
    // A body, then a pace: two answers, so it has a button.
    showHeader: true,
    scrollView: true,
  },
];

/** "Adjust the pace": back to the goal, which is always the step before. Nothing to adjust without a pace. */
function AdjustPaceButton() {
  const back = useStepBack();
  const { data } = useOnboardingContext();
  if (maternityOf(data)) return null;
  return (
    <Button variant="text" onPress={back}>
      Adjust the pace
    </Button>
  );
}

export const revealStep: OnboardingStepType = {
  screen: <OnboardingCreatingPlan key="creating-plan" />,
  completed: ({ hasCreatedPlan }) => hasCreatedPlan,
  skip: () => false,
  showHeader: true,
  scrollView: true,
  // Nothing to press while the plan is being made.
  hideNext: ({ hasCreatedPlan }) => !hasCreatedPlan,
  nextLabel: ({ data }) =>
    `Start with ${formatInteger(planTargets(data, Date.now()).detail.targets.calories)}`,
  below: ({ hasCreatedPlan }) => (hasCreatedPlan ? <AdjustPaceButton /> : null),
};

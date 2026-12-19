import React, { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import Animated from "react-native-reanimated";
import {
  CalendarDaysIcon,
  CalendarIcon,
  CalendarRangeIcon,
  DumbbellIcon,
  ShieldCheckIcon,
  SproutIcon,
  TrendingUpIcon,
  TrophyIcon,
} from "lucide-react-native";

import OnboardingSectionLayout from "@/components/onboarding/OnboardingSectionLayout";
import OnboardingStepLayout from "@/components/onboarding/OnboardingStepLayout";
import OnboardingStep from "@/components/onboarding/OnboardingStep";
import EquipmentPicker from "@/components/workout/EquipmentPicker";
import {
  EQUIP_PRESET_LABELS,
  EXPERIENCE_COPY,
  FOCUS_COPY,
  FOCUS_ICONS,
  FREQUENCY_COPY,
  INJURY_COPY,
  INJURY_ICONS,
} from "@/components/workout/workoutOptions";
import ListRow from "@/components/ui/ListRow";
import ListSection from "@/components/ui/ListSection";
import SegmentedControl from "@/components/ui/SegmentedControl";
import Select, { type SelectOption } from "@/components/ui/Select";
import Text from "@/components/ui/Text";
import { useProfile, useWorkoutPlan } from "@/lib/db/hooks";
import { updateProfileData } from "@/lib/db/repositories/profileRepository";
import { saveActiveWorkoutPlan } from "@/lib/db/repositories/workoutPlanRepository";
import { activeWorkoutKit } from "@/lib/travel/travelMode";
import { haptic } from "@/lib/ui/haptics";
import { trackEvent } from "@/lib/analytics";
import { space } from "@/lib/ui/tokens";
import { runPlanGeneration } from "@/lib/plans/planGeneration";
import { usePlanWizard, WIZARD_SUMMARY_STEP } from "@/lib/plans/usePlanWizard";
import { generatePersonalizedWorkoutPlan } from "@/lib/workout/generateWorkoutPlan";
import { matchingPreset, normalizeEquipment } from "@/lib/workout/workoutEquipment";
import {
  DEFAULT_WORKOUT_SESSION_MINUTES,
  WORKOUT_INJURIES,
  WORKOUT_SESSION_MINUTES,
  TRAINING_FOCUSES,
  type ExperienceLevel,
  type TrainingFocus,
  type WeeklyFrequency,
  type WorkoutEquipment,
  type WorkoutInjury,
} from "@/shared/domain";
import { toggleInOrder } from "@/lib/utils/toggleInOrder";

type Frequency = Exclude<WeeklyFrequency, "0">;

/** Steps: experience, days a week, focus, equipment and time, sore joints. */
const STEP_COUNT = 5;
const EQUIPMENT_STEP = 3;
const LAST_STEP = STEP_COUNT - 1;
const SUMMARY = WIZARD_SUMMARY_STEP;

/** The offered length closest to a saved one. */
function nearestLength(minutes: number | undefined): number {
  const target = minutes ?? DEFAULT_WORKOUT_SESSION_MINUTES;
  return WORKOUT_SESSION_MINUTES.reduce((best, m) => (Math.abs(m - target) < Math.abs(best - target) ? m : best));
}

/**
 * Making a workout plan, the way the meal plan is made: one question a
 * screen (a summary of the last answers when replacing a plan), then
 * straight back to the Workout tab, which shows the plan's skeleton until
 * it's ready.
 */
export default function GenerateWorkoutPlanScreen() {
  const router = useRouter();
  const profile = useProfile();
  const data = profile.data;
  const currentPlan = useWorkoutPlan();
  const kit = activeWorkoutKit(data);

  const [experience, setExperience] = useState<ExperienceLevel>(data?.resistanceTrainingExperience ?? "beginner");
  const [frequency, setFrequency] = useState<Frequency>(() =>
    data?.weeklyWorkouts && data.weeklyWorkouts !== "0" ? data.weeklyWorkouts : "3-5"
  );
  const [focus, setFocus] = useState<TrainingFocus>(data?.trainingFocus ?? "hypertrophy");
  const [equipment, setEquipment] = useState<WorkoutEquipment[]>(() => normalizeEquipment(kit.equipment));
  const [minutes, setMinutes] = useState(() => nearestLength(kit.sessionMinutes));
  const [injuries, setInjuries] = useState<WorkoutInjury[]>(() => data?.injuries ?? []);

  const experienceOptions: SelectOption[] = (
    [
      ["none", SproutIcon],
      ["beginner", TrendingUpIcon],
      ["intermediate", DumbbellIcon],
      ["advanced", TrophyIcon],
    ] as const
  ).map(([name, Icon]) => ({
    name,
    label: EXPERIENCE_COPY[name].label,
    description: EXPERIENCE_COPY[name].desc,
    Icon,
  }));
  const frequencyOptions: SelectOption[] = (
    [
      ["0-2", CalendarIcon],
      ["3-5", CalendarDaysIcon],
      ["6+", CalendarRangeIcon],
    ] as const
  ).map(([name, Icon]) => ({
    name,
    label: FREQUENCY_COPY[name].label,
    description: FREQUENCY_COPY[name].desc,
    Icon,
  }));
  const focusOptions: SelectOption[] = TRAINING_FOCUSES.map((name) => ({
    name,
    label: FOCUS_COPY[name].label,
    description: FOCUS_COPY[name].desc,
    Icon: FOCUS_ICONS[name],
  }));
  const injuryOptions: SelectOption[] = [
    { name: "none", label: "No joint pain or injuries", Icon: ShieldCheckIcon },
    ...WORKOUT_INJURIES.map((inj) => ({
      name: inj,
      label: INJURY_COPY[inj].label,
      description: INJURY_COPY[inj].desc,
      Icon: INJURY_ICONS[inj],
    })),
  ];

  const handleStartGeneration = () => {
    // A regenerate asks for a different plan than the one it replaces.
    const variant = currentPlan?.days.length ? (currentPlan.generator?.variant ?? 0) + 1 : 0;
    const updated = data
      ? {
          ...data,
          resistanceTrainingExperience: experience,
          weeklyWorkouts: frequency,
          trainingFocus: focus,
          injuries,
          // Travel keeps the home kit untouched.
          ...(data.travel?.active
            ? { travel: { ...data.travel, workoutEquipment: equipment, workoutSessionMinutes: minutes } }
            : { workoutEquipment: equipment, workoutSessionMinutes: minutes }),
        }
      : undefined;

    void runPlanGeneration("workout", {
      errorMessage: "Could not generate workout routine. Please try again.",
      generate: () =>
        generatePersonalizedWorkoutPlan({
          fitnessLevel: experience === "none" ? "beginner" : experience,
          daysPerWeek: frequency === "0-2" ? 2 : frequency === "6+" ? 6 : 4,
          focus,
          goal: data?.goal === "lose" ? "fat_loss" : data?.goal === "gain" ? "hypertrophy" : "fitness",
          profile: updated,
          equipment,
          injuries,
          sessionMinutes: minutes,
          variant,
        }),
      save: (plan) => {
        saveActiveWorkoutPlan(plan);
        haptic.success();
        trackEvent("workout_plan_generated", {
          focus,
          fitness_level: experience,
          days_per_week: frequency,
          session_minutes: minutes,
          is_regenerate: Boolean(currentPlan?.days.length),
        });
      },
    });
    // Saved now, not when the plan lands, so edits made meanwhile aren't overwritten.
    if (updated) updateProfileData(updated);
    router.replace("/app/(tabs)/workout");
  };

  const {
    step,
    fromSummary,
    openStep,
    handleNext,
    handleBack,
    pickThenAdvance,
    enteringAnimation,
    exitingAnimation,
  } = usePlanWizard({
    startOnSummary: Boolean(currentPlan?.days.length),
    lastStep: LAST_STEP,
    fallbackHref: "/app/(tabs)/workout",
    onFinish: handleStartGeneration,
  });

  const preset = matchingPreset(equipment);
  const summaryRows = [
    { step: 0, title: "Lifting experience", value: EXPERIENCE_COPY[experience].label },
    {
      step: 1,
      title: "Weekly workout days",
      value: frequencyOptions.find((o) => o.name === frequency)?.label ?? "",
    },
    { step: 2, title: "Primary training focus", value: FOCUS_COPY[focus].label },
    {
      step: EQUIPMENT_STEP,
      title: "Available equipment",
      value: `${preset ? EQUIP_PRESET_LABELS[preset] : `${equipment.length} items`} · ${minutes} min`,
    },
    {
      step: LAST_STEP,
      title: "Joint & injury care",
      value: injuries.length > 0 ? injuries.map((i) => INJURY_COPY[i].label).join(", ") : "None",
    },
  ];

  const isLast = step === SUMMARY || (step === LAST_STEP && !fromSummary);

  return (
    <OnboardingSectionLayout
      onNext={handleNext}
      nextButtonText={isLast ? "Generate plan" : fromSummary ? "Done" : "Next"}
    >
      <Animated.View
        key={`workoutplan-step-${step}`}
        style={styles.flex}
        entering={enteringAnimation}
        exiting={exitingAnimation}
      >
        <OnboardingStepLayout
          numSteps={STEP_COUNT}
          currentStep={step === SUMMARY ? LAST_STEP : step}
          showHeader
          scrollView
          onBack={handleBack}
        >
          {step === SUMMARY && (
            <OnboardingStep title="Your workout plan" description="Tap anything to change it, then make a new plan.">
              <ListSection>
                {summaryRows.map((row) => (
                  <ListRow
                    key={row.step}
                    title={row.title}
                    subtitle={row.value}
                    onPress={() => {
                      openStep(row.step);
                    }}
                  />
                ))}
              </ListSection>
            </OnboardingStep>
          )}

          {step === 0 && (
            <OnboardingStep title="How much have you lifted?" description="Sets the exercises, volume and how fast weights go up.">
              <Select
                options={experienceOptions}
                selectedOptions={[experience]}
                onSelectOption={(name) => {
                  setExperience(name as ExperienceLevel);
                  pickThenAdvance();
                }}
              />
            </OnboardingStep>
          )}

          {step === 1 && (
            <OnboardingStep title="How many days a week can you train?" description="Your week is split across these days.">
              <Select
                options={frequencyOptions}
                selectedOptions={[frequency]}
                onSelectOption={(name) => {
                  setFrequency(name as Frequency);
                  pickThenAdvance();
                }}
              />
            </OnboardingStep>
          )}

          {step === 2 && (
            <OnboardingStep title="What are you training for?" description="Shapes the rep ranges, rest and lift choice.">
              <Select
                options={focusOptions}
                selectedOptions={[focus]}
                onSelectOption={(name) => {
                  setFocus(name as TrainingFocus);
                  pickThenAdvance();
                }}
              />
            </OnboardingStep>
          )}

          {step === EQUIPMENT_STEP && (
            <OnboardingStep title="What can you train with?" description="Your routine only uses exercises you can do with this equipment.">
              <View style={styles.equipment}>
                <EquipmentPicker value={equipment} onChange={setEquipment} />
                <View style={styles.length}>
                  <Text variant="subhead" weight="600" tone="textSecondary">
                    Time per workout
                  </Text>
                  <SegmentedControl
                    options={WORKOUT_SESSION_MINUTES.map((m) => `${m} min`)}
                    selectedOption={`${minutes} min`}
                    onChange={(label) => {
                      const picked = WORKOUT_SESSION_MINUTES.find((m) => `${m} min` === label);
                      if (picked) setMinutes(picked);
                    }}
                  />
                </View>
              </View>
            </OnboardingStep>
          )}

          {step === LAST_STEP && (
            <OnboardingStep title="Any joint pain or injuries?" description="We'll leave out exercises that stress sore joints and pick safer alternatives.">
              <Select
                multiple
                options={injuryOptions}
                selectedOptions={injuries.length > 0 ? injuries : ["none"]}
                onSelectOption={(name) => {
                  if (name === "none") {
                    setInjuries([]);
                    return;
                  }
                  const inj = name as WorkoutInjury;
                  setInjuries((prev) => toggleInOrder(WORKOUT_INJURIES, prev, inj));
                }}
              />
            </OnboardingStep>
          )}
        </OnboardingStepLayout>
      </Animated.View>
    </OnboardingSectionLayout>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  equipment: {
    gap: space["2xl"],
  },
  length: {
    gap: space.sm,
  },
});

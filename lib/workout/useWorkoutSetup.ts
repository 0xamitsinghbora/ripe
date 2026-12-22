import { useRouter } from "expo-router";
import { useState } from "react";
import { trackEvent } from "@/lib/analytics";
import { experienceFromPushups } from "@/shared/body/assessBody";
import { useProfile, useWorkoutPlan } from "@/lib/db/hooks";
import { updateProfileData } from "@/lib/db/repositories/profileRepository";
import { saveActiveWorkoutPlan } from "@/lib/db/repositories/workoutPlanRepository";
import { countForBand, pushupRanges, type PushupBand } from "@/lib/onboarding/pushups";
import { runPlanGeneration } from "@/lib/plans/planGeneration";
import { activeWorkoutKit } from "@/lib/travel/travelMode";
import { haptic } from "@/lib/ui/haptics";
import type { ExperienceLevel, ProfileData, WorkoutEquipment, WorkoutInjury } from "@/shared/domain";
import { generatePersonalizedWorkoutPlan } from "./generateWorkoutPlan";
import {
  defaultSessionMinutes,
  focusForGoal,
  frequencyForDays,
  nearestLength,
  planGoalOf,
  requestGoal,
  trainingDaysOf,
  type PlanGoal,
} from "./planSetup";
import { normalizeEquipment } from "./workoutEquipment";

type Answers = {
  goal: PlanGoal;
  weekdays: number[];
  minutes: number;
  equipment: WorkoutEquipment[];
  maxDumbbellKg: number | undefined;
  injuries: WorkoutInjury[];
  pushups: PushupBand | undefined;
  experience: ExperienceLevel;
};

function startAnswers(data: ProfileData | undefined): Answers {
  const kit = activeWorkoutKit(data);
  const defaultMinutes = defaultSessionMinutes({
    workoutSessionMinutes: kit.sessionMinutes,
    weeklyWorkouts: data?.weeklyWorkouts,
  });
  return {
    goal: planGoalOf(data),
    weekdays: trainingDaysOf(data),
    minutes: nearestLength(defaultMinutes),
    equipment: normalizeEquipment(kit.equipment),
    maxDumbbellKg: data?.maxDumbbellKg,
    injuries: data?.injuries ?? [],
    pushups: data?.pushups,
    experience: data?.resistanceTrainingExperience ?? "beginner",
  };
}

/**
 * The one-screen plan setup (TR-02): answers from the profile, saved when the
 * plan is asked for. `goal` is picked already when another screen asked for it.
 */
export default function useWorkoutSetup(goal?: PlanGoal) {
  const router = useRouter();
  const data = useProfile().data;
  const currentPlan = useWorkoutPlan();
  const [answers, setAnswers] = useState(() => ({ ...startAnswers(data), ...(goal ? { goal } : {}) }));
  const hasPlan = Boolean(currentPlan?.days.length);

  const set = (changes: Partial<Answers>) => {
    setAnswers((prev) => ({ ...prev, ...changes }));
  };

  const sex = data?.sex ?? "male";
  const setPushups = (band: PushupBand) => {
    set({ pushups: band, experience: experienceFromPushups(band) });
  };
  /** "11 to 20": the range their count falls in. */
  const pushupLabel =
    answers.pushups === undefined
      ? undefined
      : pushupRanges(sex).find((r) => r.min <= countForBand(sex, answers.pushups ?? 0) && r.max >= countForBand(sex, answers.pushups ?? 0))
          ?.label;

  const build = () => {
    const { goal, weekdays, minutes, equipment, injuries, pushups, experience } = answers;
    // A regenerate asks for a different plan than the one it replaces.
    const variant = hasPlan ? (currentPlan?.generator?.variant ?? 0) + 1 : 0;
    const focus = focusForGoal(goal, data?.trainingFocus);
    const frequency = frequencyForDays(weekdays.length);
    const updated: ProfileData | undefined = data
      ? {
          ...data,
          resistanceTrainingExperience: experience,
          pushups,
          weeklyWorkouts: frequency,
          trainingWeekdays: weekdays,
          trainingFocus: focus,
          injuries,
          maxDumbbellKg: answers.maxDumbbellKg,
          // Travel keeps the home kit untouched.
          ...(data.travel?.active
            ? { travel: { ...data.travel, workoutEquipment: equipment, workoutSessionMinutes: minutes } }
            : { workoutEquipment: equipment, workoutSessionMinutes: minutes }),
        }
      : undefined;

    void runPlanGeneration("workout", {
      errorMessage: "Couldn't make your workout plan. Check your connection and try again.",
      generate: () =>
        generatePersonalizedWorkoutPlan({
          fitnessLevel: experience === "none" ? "beginner" : experience,
          daysPerWeek: weekdays.length,
          trainingWeekdays: weekdays,
          focus,
          goal: requestGoal(goal),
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
          is_regenerate: hasPlan,
        });
      },
    });
    // Saved now, not when the plan lands, so edits made meanwhile aren't overwritten.
    if (updated) updateProfileData(updated);
    router.replace("/app/(tabs)/workout");
  };

  return { answers, set, sex, setPushups, pushupLabel, hasPlan, build };
}

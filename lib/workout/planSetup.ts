import { UNIT_STEP_KG, formatLoad } from "@/lib/workout/loads";
import { matchingPreset, normalizeEquipment } from "@/lib/workout/workoutEquipment";
import {
  DEFAULT_WORKOUT_SESSION_MINUTES,
  WORKOUT_SESSION_MINUTES,
  type ExperienceLevel,
  type ProfileData,
  type TrainingFocus,
  type WeeklyFrequency,
  type WeightUnit,
  type WorkoutEquipment,
  type WorkoutInjury,
} from "@/shared/domain";
import { listNames } from "@/lib/utils/listNames";

export type PlanGoal = "lose" | "build" | "fit";

export const PLAN_GOALS: readonly { key: PlanGoal; label: string }[] = [
  { key: "lose", label: "Lose fat" },
  { key: "build", label: "Build muscle" },
  { key: "fit", label: "Get fitter" },
];

/** Joints by the name people use for them. */
export const INJURY_AREAS: Record<WorkoutInjury, string> = {
  knee_pain: "Knees",
  lower_back_injury: "Lower back",
  shoulder_impingement: "Shoulders",
  wrist_elbow_pain: "Wrists or elbows",
};

type Setup = Pick<
  ProfileData,
  "goal" | "trainingFocus" | "trainingWeekdays" | "weeklyWorkouts" | "workoutSessionMinutes" | "injuries"
>;

/** The goal shown picked: the saved training style, read with the weight goal. */
export function planGoalOf(data: Partial<Pick<Setup, "goal" | "trainingFocus">> | undefined): PlanGoal {
  const focus = data?.trainingFocus;
  if (data?.goal === "lose" && (focus === undefined || focus === "fitness")) return "lose";
  return focus === "fitness" ? "fit" : "build";
}

/** The style to save for a goal. Strength training stays strength when muscle is still the goal. */
export function focusForGoal(goal: PlanGoal, saved: TrainingFocus | undefined): TrainingFocus {
  if (goal !== "build") return "fitness";
  return saved === "strength" ? "strength" : "hypertrophy";
}

/** The plan's goal, as the server takes it. */
export function requestGoal(goal: PlanGoal): "fat_loss" | "hypertrophy" | "fitness" {
  return goal === "lose" ? "fat_loss" : goal === "build" ? "hypertrophy" : "fitness";
}

/** Days to train on: the picked ones, or an even spread of as many as they said. */
export function trainingDaysOf(data: Partial<Pick<Setup, "trainingWeekdays" | "weeklyWorkouts">> | undefined): number[] {
  if (data?.trainingWeekdays && data.trainingWeekdays.length > 0) return data.trainingWeekdays;
  if (data?.weeklyWorkouts === "0-2") return [1, 4];
  if (data?.weeklyWorkouts === "6+") return [1, 2, 3, 4, 5, 6];
  return [1, 2, 4, 5];
}

export function frequencyForDays(days: number): Exclude<WeeklyFrequency, "0"> {
  return days <= 2 ? "0-2" : days <= 5 ? "3-5" : "6+";
}

/** The offered length closest to a saved one. */
export function nearestLength(minutes: number | undefined): number {
  const target = minutes ?? DEFAULT_WORKOUT_SESSION_MINUTES;
  return WORKOUT_SESSION_MINUTES.reduce<number>(
    (best, m) => (Math.abs(m - target) < Math.abs(best - target) ? m : best),
    WORKOUT_SESSION_MINUTES[0],
  );
}

const areas = (injuries: readonly WorkoutInjury[]) => injuries.map((i) => INJURY_AREAS[i].toLowerCase());

/** Default session length shared by the Train empty card and the setup sheet. */
export function defaultSessionMinutes(data: Partial<Pick<Setup, "workoutSessionMinutes" | "weeklyWorkouts">> | undefined): number {
  return data?.workoutSessionMinutes ?? (data?.weeklyWorkouts === "0-2" ? 45 : DEFAULT_WORKOUT_SESSION_MINUTES);
}

/** "3 days, 45 minutes, built around your knees and lower back." */
export function planPitch(data: Partial<Setup> | undefined): string {
  const days = trainingDaysOf(data).length;
  const injuries = data?.injuries ?? [];
  const built = injuries.length > 0 ? `around your ${listNames(areas(injuries))}` : "for your level";
  return `${days === 1 ? "1 day" : `${days} days`}, ${nearestLength(defaultSessionMinutes(data))} minutes, built ${built}.`;
}

const ITEM_NAMES: Record<Exclude<WorkoutEquipment, "bodyweight">, string> = {
  barbell: "barbell",
  dumbbell: "dumbbells",
  machine: "machines",
  cable: "cables",
  kettlebell: "kettlebells",
  band: "bands",
};

/** "Full gym", "No equipment", or "Dumbbells to 12 kg, kettlebells, bands". */
export function equipmentSummary(
  equipment: readonly WorkoutEquipment[],
  maxDumbbellKg: number | undefined,
  unit: WeightUnit,
): string {
  const items = normalizeEquipment(equipment);
  const preset = matchingPreset(items);
  if (preset === "bodyweight") return "No equipment";
  const limit = maxDumbbellKg && items.includes("dumbbell") ? ` to ${formatLoad(maxDumbbellKg, unit)}` : "";
  if (preset === "gym") return limit ? `Full gym, dumbbells${limit}` : "Full gym";
  const line = items
    .flatMap((item) => (item === "bodyweight" ? [] : [item === "dumbbell" ? `dumbbells${limit}` : ITEM_NAMES[item]]))
    .join(", ");
  return line.charAt(0).toUpperCase() + line.slice(1);
}

/** "Knees, lower back", or "Nothing". */
export function avoidSummary(injuries: readonly WorkoutInjury[]): string {
  const line = areas(injuries).join(", ");
  return line ? line.charAt(0).toUpperCase() + line.slice(1) : "Nothing";
}

const LEVEL_NAMES: Record<ExperienceLevel, string> = {
  none: "Beginner",
  beginner: "Beginner",
  intermediate: "Intermediate",
  advanced: "Advanced",
};

/** "Intermediate · 11 to 20 push-ups". `pushups` is the range's label, when known. */
export function levelSummary(experience: ExperienceLevel | undefined, pushups: string | undefined): string {
  const level = LEVEL_NAMES[experience ?? "beginner"];
  return pushups === undefined ? level : `${level} · ${pushups} push-ups`;
}

/** What the app says it did while the plan is made. Only true things for this plan. */
export function workoutMakingSteps(data: Partial<Setup> | undefined): string[] {
  const injuries = data?.injuries ?? [];
  const days = trainingDaysOf(data).length;
  return [
    "Picked exercises for your equipment",
    injuries.length > 0 ? `Left out moves that load your ${listNames(areas(injuries))}` : "Balanced the muscles you train",
    "Set sets and reps for your level",
    days === 1 ? "Put it on your day" : `Spread ${days} days across your week`,
  ];
}

/** Where the dumbbell limit starts when it is first set. */
const FIRST_LIMIT_KG = 12;
const MAX_LIMIT_KG = 60;

/**
 * The next heaviest-dumbbell limit: 1 kg steps up to 10 kg, then 2 kg
 * (5 lb steps in pounds). Below the first step there is no limit.
 */
export function nextDumbbellLimit(kg: number | undefined, direction: 1 | -1, unit: WeightUnit): number | undefined {
  if (kg === undefined) return FIRST_LIMIT_KG;
  const step = unit === "lbs" ? UNIT_STEP_KG.lbs : kg > 10 || (kg === 10 && direction === 1) ? 2 : 1;
  const next = Math.round((kg + direction * step) * 100) / 100;
  if (next < step) return undefined;
  return Math.min(next, MAX_LIMIT_KG);
}

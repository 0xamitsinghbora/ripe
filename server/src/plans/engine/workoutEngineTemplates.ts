/**
 * Request normalization, split/day templates, exercise prescriptions, and
 * small math helpers for the rules-based workout engine.
 */
import { WORKOUT_INJURIES, type WorkoutInjury } from "../../../../shared/domain";
import type { WorkoutPlanRequest } from "../../../../shared/api";
import { ALL_EQUIPMENT, type Equipment, type LibraryExercise, type Level } from "../../../../shared/planning/exerciseLibrary";

export const WORKOUT_ENGINE_VERSION = 1;

export const MAX_ATTEMPTS = 8;
export const WARM_UP_SECONDS = 5 * 60;
export const CHANGEOVER_SECONDS = 60;
export const MIN_SETS = 2;
export const MAX_SETS = 5;
export const MAX_BEGINNER_SETS = 3;
export const START_SETS = 3;
/** The first slots of a day are its main lifts: never dropped. */
export const PROTECTED_SLOTS = 2;

// --- Request normalization -------------------------------------------------------

export type Bucket = "strength" | "hypertrophy" | "fitness" | "general";

export type NormalizedWorkoutRequest = {
  level: Level;
  days: number;
  bucket: Bucket;
  equipment: Equipment[];
  sessionMinutes: number;
  variant: number;
  /** Can't yet do a push-up: easier upper-body moves (see `FIRST_STEPS`). */
  firstSteps: boolean;
  /** Orthopedic limitations to exclude contraindicated exercises. */
  injuries: WorkoutInjury[];
  /** Senior mode (age >= 60): excludes high-impact plyo, prioritizes posture/grip/balance & 10m warmup. */
  seniorMode?: true;
  /** Ramzan mode: trims working set volume by ~25% for fasting recovery. */
  ramzanMode?: true;
  /** The weekdays picked to train on, sorted; `days` is their count. */
  weekdays?: number[];
};

export const SENIOR_EXCLUDED_IDS = new Set([
  "burpee",
  "jumping-jacks",
  "pistol-squat",
  "jump-squat",
  "box-jump",
]);

export function ageYearsAt(birthDate?: number): number | undefined {
  if (!birthDate || !Number.isFinite(birthDate)) return undefined;
  const now = new Date();
  const dob = new Date(birthDate);
  let age = now.getUTCFullYear() - dob.getUTCFullYear();
  const m = now.getUTCMonth() - dob.getUTCMonth();
  if (m < 0 || (m === 0 && now.getUTCDate() < dob.getUTCDate())) age--;
  return age;
}

/** The default when the request doesn't say: a commercial gym. */
export const FULL_GYM: readonly Equipment[] = ["barbell", "dumbbell", "machine", "cable", "bodyweight"];

export const LEVEL_RANK: Record<Level, number> = { beginner: 0, intermediate: 1, advanced: 2 };

export function normalizeWorkoutRequest(request: WorkoutPlanRequest = {}): NormalizedWorkoutRequest {
  const profile = request.profile;

  const experience = profile?.resistanceTrainingExperience;
  const level: Level = request.fitnessLevel ?? (experience && experience !== "none" ? experience : "beginner");

  const frequency = profile?.weeklyWorkouts;
  const weekdays = trainingWeekdays(request.trainingWeekdays ?? profile?.trainingWeekdays);
  const rawDays = weekdays?.length ?? request.daysPerWeek ?? (frequency === "0-2" ? 2 : frequency === "6+" ? 6 : 4);
  const days = clampInt(rawDays, 1, 7, 4);

  const goal =
    request.goal ?? (profile?.goal === "lose" ? "fat_loss" : profile?.goal === "gain" ? "hypertrophy" : "general");
  const focus = request.focus ?? profile?.trainingFocus;
  // Fat loss sets the training style whatever the focus; otherwise the
  // chosen focus wins over the broad goal.
  const bucket: Bucket =
    goal === "fat_loss" ? "fitness" : focus ?? (goal === "strength" || goal === "hypertrophy" || goal === "fitness" ? goal : "general");

  const wanted = request.equipment && request.equipment.length > 0 ? request.equipment : FULL_GYM;
  // Bodyweight is always available.
  const equipment = ALL_EQUIPMENT.filter((e) => e === "bodyweight" || wanted.includes(e));

  const sessionMinutes = clampInt(request.sessionMinutes ?? 50, 20, 120, 50);
  const variant = clampInt(request.variant ?? 0, 0, 1_000_000, 0);

  // Only a beginner: someone who lifts but can't do a push-up uses weights.
  const firstSteps = profile?.pushups === 0 && level === "beginner";

  const rawInjuries = request.injuries ?? profile?.injuries ?? [];
  const injuries = WORKOUT_INJURIES.filter((inj) => rawInjuries.includes(inj));
  const age = ageYearsAt(profile?.birthDate);
  const seniorMode = request.seniorMode === true || (age !== undefined && age >= 60);
  const ramzanMode = request.ramzanMode === true || profile?.ramzanMode === true;

  return {
    level,
    days,
    bucket,
    equipment,
    sessionMinutes,
    variant,
    firstSteps,
    injuries,
    ...(seniorMode ? { seniorMode: true as const } : {}),
    ...(ramzanMode ? { ramzanMode: true as const } : {}),
    ...(weekdays ? { weekdays } : {}),
  };
}

/** Valid picked weekdays (0-6), deduped and sorted; undefined when none. */
export function trainingWeekdays(raw: readonly number[] | undefined): number[] | undefined {
  const days = [...new Set((raw ?? []).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort((a, b) => a - b);
  return days.length > 0 ? days : undefined;
}

// --- Splits and day templates ------------------------------------------------

export type DayTemplate = {
  /** Same key = same day type; a repeat picks different exercises. */
  key: string;
  label: string;
  focus: string;
  /** Pattern slots in order (compounds first); "a|b" alternates by copy. */
  slots: string[];
};

export const FULL_A: DayTemplate = {
  key: "full_a",
  label: "Full Body A",
  focus: "Legs, Chest, Back & Shoulders",
  slots: ["squat", "h_push", "v_pull", "hinge", "iso_delt_side", "iso_triceps", "core_anti_ext"],
};
/** The only session of the week, so it covers every major muscle directly. */
export const FULL_SINGLE: DayTemplate = {
  key: "full",
  label: "Full Body",
  focus: "Legs, Chest, Back & Shoulders",
  slots: ["squat", "h_push", "v_pull", "hinge", "iso_delt_side", "core_anti_ext"],
};
export const FULL_B: DayTemplate = {
  key: "full_b",
  label: "Full Body B",
  focus: "Posterior Chain, Back, Chest & Shoulders",
  slots: ["hinge", "h_pull", "h_push", "lunge", "v_push", "iso_delt_rear", "core_rot"],
};
export const UPPER_A: DayTemplate = {
  key: "upper_a",
  label: "Upper A",
  focus: "Chest, Back, Shoulders & Arms",
  slots: ["h_push", "v_pull", "v_push", "h_pull", "iso_delt_side", "iso_biceps", "iso_triceps"],
};
export const UPPER_B: DayTemplate = {
  key: "upper_b",
  label: "Upper B",
  focus: "Back, Chest, Rear Delts & Arms",
  slots: ["v_pull", "h_push", "h_pull", "v_push", "iso_delt_rear", "iso_triceps", "iso_biceps"],
};
export const LOWER_A: DayTemplate = {
  key: "lower_a",
  label: "Lower A",
  focus: "Quads, Hamstrings, Glutes & Core",
  slots: ["squat", "hinge", "lunge", "iso_hams", "calves", "core_anti_ext"],
};
export const LOWER_B: DayTemplate = {
  key: "lower_b",
  label: "Lower B",
  focus: "Hamstrings, Glutes, Quads & Core",
  slots: ["hinge", "squat", "iso_glutes", "iso_quads", "calves", "core_rot"],
};
export const PUSH: DayTemplate = {
  key: "push",
  label: "Push",
  focus: "Chest, Shoulders & Triceps",
  slots: ["h_push", "v_push", "h_push", "iso_delt_side", "iso_chest", "iso_triceps"],
};
export const PULL: DayTemplate = {
  key: "pull",
  label: "Pull",
  focus: "Back, Rear Delts & Biceps",
  slots: ["v_pull", "h_pull", "h_pull|v_pull", "iso_delt_rear", "iso_biceps", "iso_biceps"],
};
export const LEGS: DayTemplate = {
  key: "legs",
  label: "Legs",
  focus: "Quads, Hamstrings, Glutes & Calves",
  slots: ["squat", "hinge", "lunge", "iso_quads", "iso_hams", "calves", "core_anti_ext"],
};
export const CONDITIONING: DayTemplate = {
  key: "conditioning",
  label: "Conditioning & Core",
  focus: "Conditioning & Core",
  slots: ["conditioning", "conditioning", "core_anti_ext", "core_rot"],
};

export const SPLIT_NAMES: Record<number, { beginner: string; other: string }> = {
  1: { beginner: "full body", other: "full body" },
  2: { beginner: "full body A/B", other: "full body A/B" },
  3: { beginner: "full body A/B/A", other: "upper / lower / full body" },
  4: { beginner: "upper / lower", other: "upper / lower" },
  5: { beginner: "upper / lower + full body", other: "push / pull / legs + upper / lower" },
  6: { beginner: "push / pull / legs ×2", other: "push / pull / legs ×2" },
  7: { beginner: "push / pull / legs ×2 + conditioning", other: "push / pull / legs ×2 + conditioning" },
};

export function splitFor(days: number, level: Level): DayTemplate[] {
  const beginner = level === "beginner";
  switch (days) {
    case 1:
      return [FULL_SINGLE];
    case 2:
      return [FULL_A, FULL_B];
    case 3:
      return beginner ? [FULL_A, FULL_B, FULL_A] : [UPPER_A, LOWER_A, FULL_A];
    case 4:
      return [UPPER_A, LOWER_A, UPPER_B, LOWER_B];
    case 5:
      return beginner ? [UPPER_A, LOWER_A, FULL_B, UPPER_B, LOWER_B] : [PUSH, PULL, LEGS, UPPER_B, LOWER_B];
    case 6:
      return [PUSH, PULL, LEGS, PUSH, PULL, LEGS];
    default:
      return [PUSH, PULL, LEGS, PUSH, PULL, LEGS, CONDITIONING];
  }
}

// --- Prescription --------------------------------------------------------------

export type Prescription = { reps: string; rest: number; workSeconds: number };

export const PRESCRIPTIONS: Record<Bucket, { compound: Prescription; isolation: Prescription; hold: string }> = {
  strength: { compound: { reps: "4-6", rest: 165, workSeconds: 25 }, isolation: { reps: "8-10", rest: 90, workSeconds: 35 }, hold: "20-30s" },
  hypertrophy: { compound: { reps: "6-10", rest: 120, workSeconds: 40 }, isolation: { reps: "10-15", rest: 70, workSeconds: 45 }, hold: "30-45s" },
  fitness: { compound: { reps: "10-12", rest: 75, workSeconds: 45 }, isolation: { reps: "12-15", rest: 45, workSeconds: 45 }, hold: "40-60s" },
  general: { compound: { reps: "8-10", rest: 90, workSeconds: 35 }, isolation: { reps: "10-12", rest: 60, workSeconds: 40 }, hold: "30-45s" },
};

export function prescribe(ex: LibraryExercise, bucket: Bucket): Prescription {
  const table = PRESCRIPTIONS[bucket];
  if (ex.pattern === "conditioning") {
    const work = bucket === "fitness" ? 40 : 30;
    return { reps: ex.repStyle === "seconds" ? `${work}s` : "10-12", rest: bucket === "fitness" ? 30 : 45, workSeconds: work };
  }
  const base = ex.compound ? table.compound : table.isolation;
  if (ex.repStyle === "seconds") {
    const top = Number(/(\d+)s$/.exec(table.hold)?.[1] ?? 45);
    return { reps: table.hold, rest: Math.min(base.rest, 60), workSeconds: top };
  }
  if (ex.repStyle === "per_side") return { ...base, reps: `${base.reps} / side`, workSeconds: base.workSeconds * 2 };
  return base;
}


// --- Helpers -------------------------------------------------------------------

export function findLastIndex<T>(items: T[], predicate: (item: T, index: number) => boolean): number {
  for (let i = items.length - 1; i >= 0; i--) if (predicate(items[i], i)) return i;
  return -1;
}

export function clampInt(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.round(value)));
}


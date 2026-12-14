import generateId from "@/lib/db/id";
import { readJson, storage, writeJson } from "@/lib/storage/mmkv";
import { lbsToKg } from "@/lib/units/conversions";
import { round1 } from "@/shared/math";
import type {
  VoiceWorkoutParseResponse,
  VoiceWorkoutRecentExercise,
  VoiceWorkoutSetType,
} from "@/shared/api";
import { resolveCanonicalExercise } from "@/shared/planning";
import {
  DEFAULT_REST_SECONDS,
  type WorkoutSession,
  type WorkoutSessionExercise,
  type WorkoutSet,
  type WorkoutSetType,
} from "./sessionTypes";
import { EXERCISE_CATALOG } from "./workoutCatalog";
import type { WeightUnit } from "@/shared/domain";

const VOICE_WORKOUT_ALIASES_KEY = "voice_workout_aliases";
const VOICE_WORKOUT_QUEUE_KEY = "voice_workout_queue";

export type QueuedVoiceWorkout = {
  id: string;
  transcript: string;
  preferredUnit: WeightUnit;
  workoutDate: string;
  createdAt: number;
  status: "pending" | "failed";
  lastError?: string;
};

/** The exercise's newest set note, else its own note. */
function latestNote(ex: WorkoutSession["exercises"][number]): string | undefined {
  return [...ex.sets].reverse().find((s) => s.notes?.trim())?.notes?.trim() || ex.notes?.trim() || undefined;
}

// --- Smart Context Memory (exercise aliases & recent context) -----------------

export function getVoiceExerciseAliases(): Record<string, string> {
  return readJson<Record<string, string>>(VOICE_WORKOUT_ALIASES_KEY, {});
}

export function saveVoiceExerciseAlias(rawName: string, canonicalName: string): void {
  const key = rawName.trim().toLowerCase();
  const target = canonicalName.trim();
  if (!key || !target || key === target.toLowerCase()) return;
  const current = getVoiceExerciseAliases();
  current[key] = target;
  writeJson(VOICE_WORKOUT_ALIASES_KEY, current);
}

/** Extracts recent exercises with last weight, reps, and any injury/pain notes for smart context memory. */
export function buildRecentExercisesContext(
  workoutHistory: readonly WorkoutSession[],
  limit = 25,
): VoiceWorkoutRecentExercise[] {
  const seen = new Set<string>();
  const recent: VoiceWorkoutRecentExercise[] = [];

  for (const session of workoutHistory) {
    for (const ex of session.exercises) {
      const key = ex.exerciseName.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);

      const completed = [...ex.sets].reverse().find((s) => s.completed && s.reps > 0);
      const note = latestNote(ex);

      recent.push({
        exercise_id: ex.exerciseId,
        name: ex.exerciseName,
        ...(completed && completed.weight > 0 ? { last_weight_kg: completed.weight } : {}),
        ...(completed ? { last_reps: completed.reps } : {}),
        ...(note ? { last_notes: note } : {}),
      });

      if (recent.length >= limit) return recent;
    }
  }

  return recent;
}

// --- Offline Queue ------------------------------------------------------------

export function getQueuedVoiceWorkouts(): QueuedVoiceWorkout[] {
  return readJson<QueuedVoiceWorkout[]>(VOICE_WORKOUT_QUEUE_KEY, []);
}

function saveQueue(queue: QueuedVoiceWorkout[]): void {
  if (queue.length === 0) {
    storage.delete(VOICE_WORKOUT_QUEUE_KEY);
  } else {
    writeJson(VOICE_WORKOUT_QUEUE_KEY, queue);
  }
}

export function enqueueVoiceWorkout(
  input: Omit<QueuedVoiceWorkout, "id" | "createdAt" | "status">,
): QueuedVoiceWorkout {
  const entry: QueuedVoiceWorkout = {
    ...input,
    id: generateId(),
    createdAt: Date.now(),
    status: "pending",
  };
  const next = [entry, ...getQueuedVoiceWorkouts()].slice(0, 20);
  saveQueue(next);
  return entry;
}

export function updateQueuedVoiceWorkout(id: string, patch: Partial<QueuedVoiceWorkout>): void {
  const next = getQueuedVoiceWorkouts().map((item) => (item.id === id ? { ...item, ...patch } : item));
  saveQueue(next);
}

export function removeQueuedVoiceWorkout(id: string): void {
  const next = getQueuedVoiceWorkouts().filter((item) => item.id !== id);
  saveQueue(next);
}

// --- Past Injury & Pain Note Surfacing ----------------------------------------

type ExercisePainAlert = {
  exerciseId: string;
  exerciseName: string;
  note: string;
  dateMs: number;
};

/** Returns the most recent note (e.g., shoulder/knee pain) recorded for an exercise. */
export function getLatestExerciseNote(
  workoutHistory: readonly WorkoutSession[],
  exerciseName: string,
): { note: string; dateMs: number } | null {
  const target = exerciseName.trim().toLowerCase();
  if (!target) return null;

  for (const session of workoutHistory) {
    const ex = session.exercises.find((e) => e.exerciseName.toLowerCase() === target);
    if (!ex) continue;

    const note = latestNote(ex);
    if (note) {
      return { note, dateMs: session.startTime };
    }
  }
  return null;
}

const PAIN_NOTE_KEYWORDS = /\b(pain|clicky|tight|sore|ache|twinge|pinch|stiff|hurt|injury|discomfort|strain|shoulder|knee|elbow|wrist|back|hip|neck|ankle)\b/i;

/** Surfaces recent injury/pain notes across exercises so lifters see warnings before training. */
export function getRecentWorkoutPainAlerts(
  workoutHistory: readonly WorkoutSession[],
  limit = 3,
): ExercisePainAlert[] {
  const seen = new Set<string>();
  const alerts: ExercisePainAlert[] = [];

  for (const session of workoutHistory) {
    for (const ex of session.exercises) {
      const key = ex.exerciseName.toLowerCase();
      if (seen.has(key)) continue;

      const candidates = [
        ...ex.sets.map((s) => s.notes?.trim()).filter((n): n is string => Boolean(n)),
        ...(ex.notes?.trim() ? [ex.notes.trim()] : []),
      ];
      const painNote = candidates.find((n) => PAIN_NOTE_KEYWORDS.test(n));
      if (painNote) {
        seen.add(key);
        alerts.push({
          exerciseId: ex.exerciseId,
          exerciseName: ex.exerciseName,
          note: painNote,
          dateMs: session.startTime,
        });
        if (alerts.length >= limit) return alerts;
      }
    }
  }

  return alerts;
}

// --- Conversion to WorkoutSession ---------------------------------------------

function toWorkoutSetType(type: VoiceWorkoutSetType): WorkoutSetType {
  if (type === "warmup") return "warmup";
  if (type === "dropset") return "dropset";
  if (type === "failure") return "failure";
  return "normal";
}

export function voiceWeightToKg(weight: number, unit: WeightUnit): number {
  if (!(weight > 0)) return 0;
  return round1(unit === "lbs" ? lbsToKg(weight) : weight);
}

const CATALOG_BY_ID = new Map(EXERCISE_CATALOG.map((e) => [e.id, e]));
const CATALOG_BY_NAME = new Map(EXERCISE_CATALOG.map((e) => [e.name.toLowerCase(), e]));

export function buildSessionExercisesFromVoice(
  parsed: VoiceWorkoutParseResponse,
  aliases: Record<string, string>,
): WorkoutSessionExercise[] {
  return parsed.exercises.map((ex) => {
    const resolved = resolveCanonicalExercise(ex.normalized_name || ex.raw_name, { exerciseAliases: aliases });
    const catalogHit =
      (ex.exercise_id ? CATALOG_BY_ID.get(ex.exercise_id) : undefined) ??
      CATALOG_BY_ID.get(resolved.id) ??
      CATALOG_BY_NAME.get(resolved.name.toLowerCase());

    const exerciseId = catalogHit?.id ?? ex.exercise_id ?? resolved.id;
    const exerciseName = catalogHit?.name ?? (ex.normalized_name || resolved.name);
    const muscleGroup = catalogHit?.muscleGroup ?? ex.muscle_group ?? resolved.muscleGroup;
    const equipment = catalogHit?.equipment ?? ex.equipment ?? resolved.equipment;
    const defaultRestSeconds = catalogHit?.defaultRestSeconds ?? DEFAULT_REST_SECONDS;

    const sets: WorkoutSet[] = ex.sets.map((s, idx) => ({
      id: generateId(),
      type: toWorkoutSetType(s.set_type),
      setNumber: idx + 1,
      weight: voiceWeightToKg(s.weight, s.unit),
      reps: Math.max(1, Math.round(s.reps)),
      completed: true,
      ...(s.rpe !== null ? { rpe: s.rpe } : {}),
      ...(s.notes ? { notes: s.notes } : {}),
    }));

    const noteSummary = ex.sets
      .map((s) => s.notes?.trim())
      .filter((n): n is string => Boolean(n))
      .join("; ");

    return {
      instanceId: generateId(),
      exerciseId,
      exerciseName,
      muscleGroup,
      equipment,
      restTimerSeconds: defaultRestSeconds,
      ...(noteSummary ? { notes: noteSummary } : {}),
      sets,
    };
  });
}

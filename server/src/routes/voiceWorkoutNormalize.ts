import type { z } from "zod";
import {
  VOICE_WORKOUT_SET_TYPES,
  type VoiceWorkoutExercise,
  type VoiceWorkoutParseResponse,
  type VoiceWorkoutSet,
  type VoiceWorkoutSetType,
} from "../../../shared/api";
import { WEIGHT_UNITS, type WeightUnit } from "../../../shared/domain";
import { round1 } from "../../../shared/math";
import { resolveCanonicalExercise } from "../../../shared/planning";
import type { VoiceWorkoutParseSchema } from "./requestSchemas";

const VALID_VOICE_SET_TYPES = new Set<string>(VOICE_WORKOUT_SET_TYPES);

export function normalizeModelVoiceWorkout(
  raw: unknown,
  context: {
    fallbackDate: string;
    preferredUnit: WeightUnit;
    recentExercises: z.infer<typeof VoiceWorkoutParseSchema>["recent_exercises"];
    exerciseAliases: Record<string, string>;
  },
): Omit<VoiceWorkoutParseResponse, "generatedByModel"> | null {
  if (!raw || typeof raw !== "object") return null;
  const rec = raw as Record<string, unknown>;
  if (!Array.isArray(rec.exercises)) return null;

  const exercises: VoiceWorkoutExercise[] = [];
  for (const item of rec.exercises) {
    if (!item || typeof item !== "object") continue;
    const ex = item as Record<string, unknown>;
    const rawName = typeof ex.raw_name === "string" && ex.raw_name.trim() ? ex.raw_name.trim() : "";
    const normName = typeof ex.normalized_name === "string" && ex.normalized_name.trim() ? ex.normalized_name.trim() : rawName;
    if (!normName) continue;

    const resolved = resolveCanonicalExercise(normName, {
      exerciseAliases: context.exerciseAliases,
      recentExercises: context.recentExercises,
    });

    const setsRaw = Array.isArray(ex.sets) ? ex.sets : [];
    const sets: VoiceWorkoutSet[] = [];
    for (const s of setsRaw as unknown[]) {
      if (!s || typeof s !== "object") continue;
      const sr = s as Record<string, unknown>;
      const setType: VoiceWorkoutSetType =
        typeof sr.set_type === "string" && VALID_VOICE_SET_TYPES.has(sr.set_type)
          ? (sr.set_type as VoiceWorkoutSetType)
          : "working";
      const weight =
        typeof sr.weight === "number" && Number.isFinite(sr.weight) && sr.weight >= 0
          ? Math.min(1500, round1(sr.weight))
          : 0;
      const unit: WeightUnit = WEIGHT_UNITS.find((u) => u === sr.unit) ?? context.preferredUnit;
      const reps =
        typeof sr.reps === "number" && Number.isFinite(sr.reps) && sr.reps > 0
          ? Math.min(500, Math.round(sr.reps))
          : 1;
      const rpe =
        typeof sr.rpe === "number" && Number.isFinite(sr.rpe) && sr.rpe >= 5 && sr.rpe <= 10
          ? round1(sr.rpe)
          : null;
      const notes = typeof sr.notes === "string" && sr.notes.trim() ? sr.notes.trim().slice(0, 300) : null;

      sets.push({
        set_number: sets.length + 1,
        set_type: setType,
        weight,
        unit,
        reps,
        rpe,
        notes,
      });
    }

    if (sets.length === 0) continue;
    exercises.push({
      raw_name: rawName || resolved.name,
      normalized_name: resolved.name,
      exercise_id: resolved.id,
      muscle_group: resolved.muscleGroup,
      equipment: resolved.equipment,
      sets,
    });
  }

  if (exercises.length === 0) return null;

  const workoutDate =
    typeof rec.workout_date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(rec.workout_date)
      ? rec.workout_date
      : context.fallbackDate;

  const workoutTitle =
    typeof rec.workout_title === "string" && rec.workout_title.trim()
      ? rec.workout_title.trim().slice(0, 80)
      : undefined;

  const overallNotes =
    typeof rec.overall_notes === "string" && rec.overall_notes.trim()
      ? rec.overall_notes.trim().slice(0, 500)
      : null;

  const ambiguities = Array.isArray(rec.ambiguities)
    ? rec.ambiguities
        .filter((a): a is string => typeof a === "string" && a.trim().length > 0)
        .map((a) => a.trim().slice(0, 300))
    : [];

  return {
    workout_date: workoutDate,
    ...(workoutTitle ? { workout_title: workoutTitle } : {}),
    overall_notes: overallNotes,
    exercises,
    ambiguities,
  };
}


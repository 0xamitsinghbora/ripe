import type { VoiceWorkoutExercise, VoiceWorkoutParseResponse, VoiceWorkoutSet } from "@/shared/api";
import type { WeightUnit } from "@/shared/domain";
import type { CatalogExercise } from "./workoutCatalog";
import type { WorkoutSessionExercise } from "./sessionTypes";

const setText = (s: VoiceWorkoutSet) => (s.weight > 0 ? `${s.weight} ${s.unit} × ${s.reps}` : `${s.reps} reps`);

/** "3 × 8 · 40 kg" when the sets share a weight, else each one: "40 kg × 8, 45 kg × 6". */
export function spokenSets(sets: readonly VoiceWorkoutSet[]): string {
  if (sets.length === 0) return "No sets";
  const [first] = sets;
  if (!sets.every((s) => s.weight === first.weight && s.unit === first.unit)) return sets.map(setText).join(", ");
  const reps = sets.map((s) => s.reps);
  const low = Math.min(...reps);
  const high = Math.max(...reps);
  const range = low === high ? String(low) : `${low}–${high}`;
  return `${sets.length} × ${range}${first.weight > 0 ? ` · ${first.weight} ${first.unit}` : ""}`;
}

export function spokenSetCount(workout: VoiceWorkoutParseResponse): number {
  return workout.exercises.reduce((sum, ex) => sum + ex.sets.length, 0);
}

const renumber = (sets: readonly VoiceWorkoutSet[]) => sets.map((s, i) => ({ ...s, set_number: i + 1 }));

/** One more set like the last. */
export function withSetAdded(ex: VoiceWorkoutExercise, unit: WeightUnit): VoiceWorkoutExercise {
  const last = ex.sets.at(-1);
  const next: VoiceWorkoutSet = last
    ? { ...last, notes: null }
    : { set_number: 1, set_type: "working", weight: 0, unit, reps: 10, rpe: null, notes: null };
  return { ...ex, sets: renumber([...ex.sets, next]) };
}

export function withSetRemoved(ex: VoiceWorkoutExercise, index: number): VoiceWorkoutExercise {
  return { ...ex, sets: renumber(ex.sets.filter((_, i) => i !== index)) };
}

export function withSetChanged(ex: VoiceWorkoutExercise, index: number, patch: Partial<VoiceWorkoutSet>): VoiceWorkoutExercise {
  return { ...ex, sets: ex.sets.map((s, i) => (i === index ? { ...s, ...patch } : s)) };
}

/** The same sets under another exercise. */
export function withExercise(ex: VoiceWorkoutExercise, picked: CatalogExercise): VoiceWorkoutExercise {
  return {
    ...ex,
    normalized_name: picked.name,
    exercise_id: picked.id,
    muscle_group: picked.muscleGroup,
    equipment: picked.equipment,
  };
}

/**
 * Puts finished sets into a running workout: they fill the open sets of the
 * same exercise, extra ones are added, and new exercises go at the end.
 */
export function mergeIntoRunning(
  running: readonly WorkoutSessionExercise[],
  spoken: readonly WorkoutSessionExercise[],
): WorkoutSessionExercise[] {
  const result = [...running];
  for (const ex of spoken) {
    const at = result.findIndex((r) => r.exerciseName.toLowerCase() === ex.exerciseName.toLowerCase());
    if (at < 0) {
      result.push(ex);
      continue;
    }
    const waiting = [...ex.sets];
    const filled = result[at].sets.map((set) => {
      const said = set.completed ? undefined : waiting.shift();
      return said ? { ...said, id: set.id, previous: set.previous } : set;
    });
    result[at] = {
      ...result[at],
      sets: [...filled, ...waiting].map((s, i) => ({ ...s, setNumber: i + 1 })),
    };
  }
  return result;
}

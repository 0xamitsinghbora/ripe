import type { WeightUnit } from "@/shared/domain";
import { formatLoad, isTimed } from "./loads";
import {
  DEFAULT_REST_SECONDS,
  type WorkoutRoutine,
  type WorkoutSession,
  type WorkoutSessionExercise,
  type WorkoutSet,
} from "./sessionTypes";

/** "How hard was it?" and the effort out of 10 each answer is saved as. */
export const EFFORTS = [
  { label: "Easy", rpe: 3 },
  { label: "Just right", rpe: 6 },
  { label: "Too hard", rpe: 9 },
] as const;

/** "12 kg × 10", "10 reps", "30 sec". */
export function setText(
  set: Pick<WorkoutSet, "weight" | "reps">,
  exercise: Pick<WorkoutSessionExercise, "exerciseName" | "exerciseId" | "targetReps">,
  unit: WeightUnit,
): string {
  const timed = isTimed(exercise);
  if (set.weight > 0) return `${formatLoad(set.weight, unit)} × ${set.reps}${timed ? " sec" : ""}`;
  return timed ? `${set.reps} sec` : set.reps === 1 ? "1 rep" : `${set.reps} reps`;
}

/** A past workout as one to start again: the same exercises, sets and reps. */
export function repeatRoutine(session: WorkoutSession): WorkoutRoutine {
  return {
    id: `repeat-${session.id}`,
    title: session.title,
    exercises: session.exercises.map((ex) => ({
      exerciseId: ex.exerciseId,
      exerciseName: ex.exerciseName,
      muscleGroup: ex.muscleGroup,
      equipment: ex.equipment,
      targetSets: ex.sets.length,
      targetReps: ex.targetReps ?? String(ex.sets.at(-1)?.reps ?? 10),
      restTimerSeconds: ex.restTimerSeconds || DEFAULT_REST_SECONDS,
    })),
  };
}

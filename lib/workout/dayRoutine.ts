import { EXERCISE_CATALOG } from "@/lib/workout/workoutCatalog";
import { EXERCISE_LIBRARY, type Equipment, type Muscle } from "@/shared/planning/exerciseLibrary";
import type { WorkoutDay, WorkoutExercise } from "@/shared/plans";
import type { RoutineExerciseTemplate, WorkoutRoutine } from "./sessionTypes";

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Library muscle ("back") to the session's label ("Back"). */
export const toMuscleGroup = (m: Muscle | undefined) => (m ? capitalize(m) : "Other");

/** Library kit to the session's labels; the session has no kettlebell or band. */
export const toEquipmentType = (e: Equipment | undefined) =>
  !e || e === "kettlebell" || e === "band" ? "Other" : capitalize(e);

/** The target a plan sets for a lift after what was logged before. */
export type NextTarget = { nextTargetWeightKg: number; nextTargetReps: number };

/** Where `progressionTargets` keeps a plan exercise's target. */
export const targetKey = (name: string, reps: string) => `${name.toLowerCase()}::${reps}`;

function template(
  ex: WorkoutExercise,
  setsFor: (sets: number) => number,
  targets: Readonly<Record<string, NextTarget | undefined>>,
): RoutineExerciseTemplate {
  const matches = (e: { id: string; name: string }) =>
    (ex.exerciseId !== undefined && e.id === ex.exerciseId) || e.name.toLowerCase() === ex.name.toLowerCase();
  const hit = EXERCISE_CATALOG.find(matches);
  // Plan exercises come from the planning library; most also exist in the
  // logging catalog, and the rest borrow their muscle and kit from the library.
  const lib = hit ? undefined : EXERCISE_LIBRARY.find(matches);
  const next = targets[targetKey(ex.name, ex.reps)];
  return {
    exerciseId: hit?.id ?? ex.exerciseId ?? lib?.id ?? `custom-${ex.name.toLowerCase().replace(/\s+/g, "-")}`,
    exerciseName: hit?.name ?? ex.name,
    muscleGroup: hit?.muscleGroup ?? toMuscleGroup(lib?.primary[0]),
    equipment: hit?.equipment ?? toEquipmentType(lib?.equipment[0]),
    targetSets: setsFor(ex.sets),
    targetReps: ex.reps,
    restTimerSeconds: ex.restSeconds,
    ...(next && next.nextTargetWeightKg > 0 ? { nextWeightKg: next.nextTargetWeightKg } : {}),
    ...(next && next.nextTargetReps > 0 ? { nextReps: next.nextTargetReps } : {}),
    // ex.notes is a coaching cue, not the lifter's note: copied in, it is saved
    // with the session and read back as a pain alert or "last session note".
  };
}

/** "Day 1 — Upper A" as "Upper A"; the place in the list already says which day. */
export const dayTitle = (name: string) => name.replace(/^Day \d+\s*[—–:-]\s*/i, "") || name;

/** A planned day as a routine, its exercises and targets prefilled. */
export function dayRoutine(
  day: WorkoutDay,
  id: string,
  setsFor: (sets: number) => number = (s) => s,
  targets: Readonly<Record<string, NextTarget | undefined>> = {},
): WorkoutRoutine {
  return {
    id,
    title: dayTitle(day.name),
    description: day.focus,
    exercises: day.exercises.map((ex) => template(ex, setsFor, targets)),
  };
}

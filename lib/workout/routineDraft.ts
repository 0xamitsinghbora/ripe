import { DEFAULT_REST_SECONDS, type RoutineExerciseTemplate, type WorkoutRoutine } from "./sessionTypes";
import type { CatalogExercise } from "./workoutCatalog";

/** "Routine 1", or the first number that's free. */
export function nextRoutineName(routines: readonly Pick<WorkoutRoutine, "title">[]): string {
  const taken = new Set(routines.map((r) => r.title.trim().toLowerCase()));
  let n = 1;
  while (taken.has(`routine ${n}`)) n++;
  return `Routine ${n}`;
}

/** The list with one item moved; unchanged when either place doesn't exist. */
export function moveItem<T>(items: readonly T[], from: number, to: number): T[] {
  const next = [...items];
  if (from === to || from < 0 || to < 0 || from >= next.length || to >= next.length) return next;
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

/** A picked exercise with the usual 3 sets of 8 to 12. */
export function newTemplate(ex: CatalogExercise): RoutineExerciseTemplate {
  return {
    exerciseId: ex.id,
    exerciseName: ex.name,
    muscleGroup: ex.muscleGroup,
    equipment: ex.equipment,
    targetSets: 3,
    targetReps: "8-12",
    restTimerSeconds: ex.defaultRestSeconds || DEFAULT_REST_SECONDS,
  };
}

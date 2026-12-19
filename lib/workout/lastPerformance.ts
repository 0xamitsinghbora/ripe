import type { WorkoutSession } from "./sessionTypes";

export type LastPerformance = { weight: number; reps: number };

/**
 * What was done the last time this exercise was logged. `setIndex` asks for
 * that set (the third set against the third set), else the last one done.
 * `history` is newest first.
 */
export function lastPerformance(
  history: readonly Pick<WorkoutSession, "exercises">[],
  exerciseName: string,
  setIndex?: number,
): LastPerformance | undefined {
  const name = exerciseName.toLowerCase();
  for (const session of history) {
    const found = session.exercises.find((e) => e.exerciseName.toLowerCase() === name);
    const done = found?.sets.filter((s) => s.completed && s.reps > 0) ?? [];
    const set = (setIndex === undefined ? undefined : done.at(setIndex)) ?? done.at(-1);
    if (set) return { weight: set.weight, reps: set.reps };
  }
  return undefined;
}

import { HOUR_MS } from "@/shared/math";
import type { LastPerformance } from "./lastPerformance";
import { firstTarget, isTimed, repsAfterSwap } from "./loads";
import type { WorkoutSession, WorkoutSessionExercise, WorkoutSet } from "./sessionTypes";

type Session = Pick<WorkoutSession, "exercises" | "currentId">;

const isOpen = (ex: WorkoutSessionExercise) => ex.sets.some((s) => !s.completed);

/** The exercise on screen: the one picked, else the first with a set to do, else the last. */
export function currentExercise(session: Session): WorkoutSessionExercise | undefined {
  return (
    session.exercises.find((ex) => ex.instanceId === session.currentId) ?? session.exercises.find(isOpen) ?? session.exercises.at(-1)
  );
}

/** What comes after an exercise: the next one with a set to do, then any skipped earlier. */
export function exerciseAfter(session: Session, instanceId: string): WorkoutSessionExercise | undefined {
  const at = session.exercises.findIndex((ex) => ex.instanceId === instanceId);
  const others = [...session.exercises.slice(at + 1), ...session.exercises.slice(0, Math.max(at, 0))];
  return others.find(isOpen);
}

export type UpNext = { exercise: WorkoutSessionExercise; set: WorkoutSet; number: number };

/** The set to do next: in this exercise while it has one, else in the next. */
export function upNext(session: Session, instanceId: string | undefined): UpNext | undefined {
  const here = session.exercises.find((ex) => ex.instanceId === instanceId);
  const exercise = here && isOpen(here) ? here : instanceId ? exerciseAfter(session, instanceId) : session.exercises.find(isOpen);
  const index = exercise?.sets.findIndex((s) => !s.completed) ?? -1;
  return exercise && index >= 0 ? { exercise, set: exercise.sets[index], number: index + 1 } : undefined;
}

/** Seconds of rest left at `now`, never below zero. */
export function restLeft(endsAt: number, now: number): number {
  return Math.max(0, Math.ceil((endsAt - now) / 1000));
}

/** This long without a set done means the workout was forgotten, not still going. */
const FORGOTTEN_MS = HOUR_MS;

/** When a workout finished now really ended: at its last set, if it was then forgotten. */
export function workoutEnd(session: Pick<WorkoutSession, "startTime" | "lastSetAt">, now: number): number {
  const { startTime, lastSetAt } = session;
  if (lastSetAt === undefined || lastSetAt < startTime || now - lastSetAt <= FORGOTTEN_MS) return now;
  return lastSetAt;
}

type Replacement = {
  exerciseId: string;
  exerciseName: string;
  muscleGroup: string;
  equipment: string;
  startingWeightKg?: number;
};

/**
 * Swaps an exercise for the sets still to do. Sets already done stay under the
 * old name, and the new one follows them as `newId`.
 */
export function swapInSession(
  exercises: readonly WorkoutSessionExercise[],
  instanceId: string,
  to: Replacement,
  last: LastPerformance | undefined,
  newId: string,
): WorkoutSessionExercise[] {
  return exercises.flatMap((ex) => {
    if (ex.instanceId !== instanceId) return [ex];
    const done = ex.sets.filter((s) => s.completed);
    const open = ex.sets.filter((s) => !s.completed);
    const asked = ex.targetReps ?? (isTimed(ex) ? "30 sec" : "10");
    const targetReps = repsAfterSwap(asked, to);
    const sets = open.length > 0 ? open : [{ ...ex.sets[0], id: `${newId}-1`, type: "normal" as const, completed: false }];
    const swapped: WorkoutSessionExercise = {
      instanceId: done.length > 0 ? newId : instanceId,
      exerciseId: to.exerciseId,
      exerciseName: to.exerciseName,
      muscleGroup: to.muscleGroup,
      equipment: to.equipment,
      restTimerSeconds: ex.restTimerSeconds,
      targetReps,
      sets: sets.map((s, i) => ({
        ...s,
        setNumber: i + 1,
        weight: last?.weight ?? to.startingWeightKg ?? 0,
        reps: targetReps === asked ? s.reps : (last?.reps ?? firstTarget(targetReps)),
        previous: last,
      })),
    };
    return done.length > 0 ? [{ ...ex, sets: done }, swapped] : [swapped];
  });
}

/** Takes a swap back: the old exercise returns and what replaced it goes. */
export function undoSwap(
  exercises: readonly WorkoutSessionExercise[],
  before: WorkoutSessionExercise,
  newId: string,
): WorkoutSessionExercise[] {
  return exercises.filter((ex) => ex.instanceId !== newId).map((ex) => (ex.instanceId === before.instanceId ? before : ex));
}

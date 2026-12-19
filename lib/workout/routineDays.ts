import { isSameDay } from "date-fns";
import type { WorkoutRoutine, WorkoutSession } from "./sessionTypes";

/** Every weekday a saved routine repeats on; undefined when none does. */
export function scheduledDays(routines: readonly Pick<WorkoutRoutine, "weekdays">[]): number[] | undefined {
  const days = [...new Set(routines.flatMap((r) => r.weekdays ?? []))].sort((a, b) => a - b);
  return days.length > 0 ? days : undefined;
}

/** The saved routine that repeats today, one still to do before one already done. */
export function routineFor(
  routines: readonly WorkoutRoutine[],
  now: number,
  history: readonly Pick<WorkoutSession, "routineId" | "startTime">[],
): { routine: WorkoutRoutine; done: boolean } | undefined {
  const weekday = new Date(now).getDay();
  const today = routines
    .filter((r) => r.weekdays?.includes(weekday))
    .map((routine) => ({
      routine,
      done: history.some((s) => s.routineId === routine.id && isSameDay(s.startTime, now)),
    }));
  return today.find((r) => !r.done) ?? today.at(0);
}

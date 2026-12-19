import type { WeightUnit } from "@/shared/domain";
import { upNext } from "./liveSession";
import { setText } from "./sessionLog";
import type { WorkoutSession } from "./sessionTypes";

/** "Next: Shoulder press, 10 kg × 10", for the rest notification. */
export function nextSetLine(
  session: Pick<WorkoutSession, "exercises" | "currentId">,
  instanceId: string | undefined,
  unit: WeightUnit,
): string {
  const next = upNext(session, instanceId);
  return next ? `Next: ${next.exercise.exerciseName}, ${setText(next.set, next.exercise, unit)}` : "That was the last set";
}

import { round1 } from "@/shared/math";
import { isTimed, loadMultiplier } from "./loads";
import { isSetLogged, type PersonalRecord, type WorkoutSession } from "./sessionTypes";

/**
 * Computes completed-session summary totals (volume, sets, reps) and max-weight
 * personal records against prior workout history.
 */
export function finalizeWorkoutSession(
  baseSession: WorkoutSession,
  workoutHistory: readonly WorkoutSession[],
  endTime: number,
  durationSeconds: number,
): WorkoutSession {
  let totalVolume = 0;
  let totalSets = 0;
  let totalReps = 0;
  const prs: PersonalRecord[] = [];

  for (const ex of baseSession.exercises) {
    let maxWeightInSession = 0;
    const timed = isTimed(ex);
    const multiplier = loadMultiplier(ex);
    for (const s of ex.sets) {
      // Bodyweight sets count too; only seconds aren't reps.
      if (isSetLogged(s)) {
        totalVolume += s.weight * s.reps * multiplier;
        totalSets += 1;
        if (!timed) totalReps += s.reps;
        if (s.weight > maxWeightInSession) {
          maxWeightInSession = s.weight;
        }
      }
    }

    if (maxWeightInSession > 0) {
      let historicalMaxWeight = 0;
      for (const past of workoutHistory) {
        const pastEx = past.exercises.find((e) => e.exerciseName === ex.exerciseName);
        if (!pastEx) continue;
        for (const pastSet of pastEx.sets) {
          if (pastSet.completed && pastSet.weight > historicalMaxWeight) {
            historicalMaxWeight = pastSet.weight;
          }
        }
      }

      if (maxWeightInSession > historicalMaxWeight && historicalMaxWeight > 0) {
        prs.push({
          exerciseName: ex.exerciseName,
          type: "max_weight",
          value: `${maxWeightInSession} kg`,
          previousValue: `${historicalMaxWeight} kg`,
        });
      }
    }
  }

  return {
    ...baseSession,
    endTime,
    durationSeconds,
    volumeKg: round1(totalVolume),
    totalSets,
    totalReps,
    prs,
  };
}

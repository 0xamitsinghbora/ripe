const UPPER = new Set(["chest", "back", "shoulders", "biceps", "triceps"]);
const LOWER = new Set(["quads", "hamstrings", "glutes", "calves"]);

/** Two easy moves that wake up the joints this workout uses. */
export function warmUpMoves(muscleGroups: readonly string[]): string {
  const has = (set: ReadonlySet<string>) => muscleGroups.some((m) => set.has(m.toLowerCase()));
  const upper = has(UPPER);
  const lower = has(LOWER);
  if (upper && lower) return "arm circles, slow squats";
  if (lower) return "leg swings, slow squats";
  if (upper) return "arm circles, shoulder rolls";
  return "march on the spot, hip circles";
}

/** Lifting a set, and getting to the next exercise. */
const SET_SECONDS = 40;

/** About how long a routine takes, to the nearest 5 minutes: sets, rests and the warm-up. */
export function routineMinutes(
  exercises: readonly { targetSets: number; restTimerSeconds: number }[],
  warmUpMinutes: number,
): number {
  const seconds = exercises.reduce((sum, ex) => sum + ex.targetSets * (SET_SECONDS + ex.restTimerSeconds), 0);
  return Math.max(5, Math.round((warmUpMinutes + seconds / 60) / 5) * 5);
}

import type { WorkoutInjury } from "../domain";
import type { WorkoutDay, WorkoutExercise } from "../plans";
import { EXERCISE_LIBRARY, isExerciseSafeForInjuries, type LibraryExercise } from "./exerciseLibrary";

/** Minutes the starter takes: a 5-minute warm-up plus 3 rounds of the circuit. */
export const STARTER_MINUTES = 20;
const ROUNDS = 3;
const WORK_SECONDS = 30;
const REST_SECONDS = 20;

/**
 * Each slot of the circuit, easiest-to-joints last: the first safe one is used.
 * Bodyweight only, so it works in a bedroom or a hotel.
 */
const SLOTS: readonly (readonly string[])[] = [
  ["bw-squat", "glute-bridge", "straight-leg-raise"],
  ["incline-push-up", "wall-push-up", "prone-y-raise"],
  ["glute-bridge", "dead-bug"],
  ["doorframe-row", "superman-lat-pull", "prone-t-raise"],
  ["dead-bug", "side-plank"],
  ["jumping-jacks", "shadow-boxing"],
];

type StarterOptions = {
  injuries?: readonly WorkoutInjury[];
  /** Can do a floor push-up: the push slot uses it. */
  canPushUp?: boolean;
  /** 60+, or anyone asking for no jumping: no high-impact moves. */
  lowImpact?: boolean;
};

const byId = new Map(EXERCISE_LIBRARY.map((e) => [e.id, e]));

function usable(ex: LibraryExercise, opts: StarterOptions): boolean {
  if (!isExerciseSafeForInjuries(ex, opts.injuries ?? [])) return false;
  return !(opts.lowImpact && ex.jointStressTags.includes("high_impact"));
}

function asExercise(ex: LibraryExercise): WorkoutExercise {
  const timed = ex.repStyle === "seconds";
  return {
    name: ex.name,
    sets: ROUNDS,
    reps: timed ? `${WORK_SECONDS} sec` : ex.repStyle === "per_side" ? "8 per side" : "10",
    restSeconds: REST_SECONDS,
    notes: ex.cue,
  };
}

/**
 * A 20-minute full-body session with no equipment: for a first workout, a
 * busy day, or "Add a 20-minute session" from the weekly report. Same
 * options give the same session.
 */
export function starterWorkout(opts: StarterOptions = {}): WorkoutDay {
  const used = new Set<string>();
  const exercises: WorkoutExercise[] = [];
  for (const [i, slot] of SLOTS.entries()) {
    const ids = i === 1 && opts.canPushUp ? ["ex-pushups", ...slot] : slot;
    const pick = ids
      .map((id) => byId.get(id))
      .find((ex): ex is LibraryExercise => ex !== undefined && !used.has(ex.id) && usable(ex, opts));
    if (!pick) continue;
    used.add(pick.id);
    exercises.push(asExercise(pick));
  }
  return {
    name: "20-minute starter",
    focus: `Full body, no equipment: ${ROUNDS} rounds, rest ${REST_SECONDS} seconds between moves`,
    exercises,
  };
}

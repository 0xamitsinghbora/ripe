import type { WorkoutInjury } from "@/shared/domain";
import {
  EXERCISE_LIBRARY,
  findLibraryExercise,
  getExerciseSubstitutes,
  isExerciseSafeForInjuries,
  type LibraryExercise,
} from "@/shared/planning/exerciseLibrary";

/** Well-known exercises each injury rules out, best known first. */
const RULED_OUT: Record<WorkoutInjury, readonly string[]> = {
  knee_pain: ["ex-squat", "bb-reverse-lunge", "burpee"],
  lower_back_injury: ["ex-deadlift", "ex-barbell-row", "ex-rdl"],
  shoulder_impingement: ["ex-bench-press", "ex-ohp", "ex-ab-wheel"],
  wrist_elbow_pain: ["ex-pushups", "ex-ohp", "ex-front-squat"],
};

export type InjurySwap = { from: string; to: string };

/**
 * The same movement done safely, or, where every version of it is ruled out
 * (no squat suits a sore knee), another exercise for the same muscle.
 */
function saferFor(from: LibraryExercise, injuries: readonly WorkoutInjury[], used: ReadonlySet<string>) {
  return (
    getExerciseSubstitutes(from.id, undefined, injuries).find((s) => !used.has(s.id)) ??
    EXERCISE_LIBRARY.filter(
      (e) =>
        !used.has(e.id) &&
        e.primary.some((muscle) => from.primary.includes(muscle)) &&
        isExerciseSafeForInjuries(e, injuries),
    )
      // The gentlest first: a heavy deadlift is no kind swap for a sore knee.
      .sort((a, b) => a.fatigue - b.fatigue)
      .at(0)
  );
}

/**
 * A few examples of what the plan changes for these injuries, taken from the
 * same rules the planner uses. Injuries take turns, so each one shows.
 */
export function injurySwaps(injuries: readonly WorkoutInjury[], limit = 3): InjurySwap[] {
  const swaps: InjurySwap[] = [];
  const used = new Set<string>();
  const rounds = Math.max(0, ...injuries.map((i) => RULED_OUT[i].length));
  for (let round = 0; round < rounds; round++) {
    for (const injury of injuries) {
      const id = RULED_OUT[injury].at(round);
      const from = id === undefined ? undefined : findLibraryExercise(id);
      if (!from || used.has(from.id) || isExerciseSafeForInjuries(from, injuries)) continue;
      const to = saferFor(from, injuries, used);
      if (!to) continue;
      used.add(from.id).add(to.id);
      swaps.push({ from: from.name, to: to.name });
      if (swaps.length === limit) return swaps;
    }
  }
  return swaps;
}

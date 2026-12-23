import type { WeightUnit } from "@/shared/domain";
import { WEEK_MS } from "@/shared/math";
import { lastPerformance } from "./lastPerformance";
import { formatLoad, isTimed } from "./loads";
import { isSetLogged, type WorkoutSession, type WorkoutSessionExercise } from "./sessionTypes";

export type WorkoutHighlight = {
  /** "Shoulder press: 10 kg, up from 8 kg". */
  title: string;
  /** "Your first increase in 3 weeks". */
  detail?: string;
  /** For a row in the history: "Shoulder press +2 kg". */
  short: string;
};

/** Below this a timer was probably left running, or barely started. */
const LONGEST_MAX_SECONDS = 4 * 3600;
const LONGEST_MIN_HISTORY = 3;

type Best = { weight: number; reps: number };

function bestSet(ex: Pick<WorkoutSessionExercise, "sets">): Best | undefined {
  return ex.sets
    .filter((s) => isSetLogged(s) && s.type !== "warmup")
    .reduce<Best | undefined>(
      (best, s) =>
        !best || s.weight > best.weight || (s.weight === best.weight && s.reps > best.reps)
          ? { weight: s.weight, reps: s.reps }
          : best,
      undefined,
    );
}

/** The last time this exercise was done before, as its best set. */
function bestBefore(history: readonly WorkoutSession[], name: string): (Best & { index: number }) | undefined {
  for (const [index, session] of history.entries()) {
    const found = session.exercises.find((e) => e.exerciseName.toLowerCase() === name);
    const best = found && bestSet(found);
    if (best) return { ...best, index };
  }
  return undefined;
}

/** Weeks since this exercise last got heavier; undefined when it never did. */
function weeksSinceIncrease(history: readonly WorkoutSession[], name: string, now: number): number | undefined {
  let newer: { best: Best; at: number } | undefined;
  for (const session of history) {
    const found = session.exercises.find((e) => e.exerciseName.toLowerCase() === name);
    const best = found && bestSet(found);
    if (!best) continue;
    if (newer && best.weight < newer.best.weight) return Math.round((now - newer.at) / WEEK_MS);
    newer = { best, at: session.startTime };
  }
  return undefined;
}

/**
 * The one thing worth saying about a workout: the biggest weight increase,
 * else more reps at the same weight, the first workout ever, or the longest.
 * Null when there is nothing true to praise.
 */
export function workoutHighlight(
  session: WorkoutSession,
  allHistory: readonly WorkoutSession[],
  unit: WeightUnit,
): WorkoutHighlight | null {
  const history = allHistory
    .filter((s) => s.id !== session.id && s.startTime < session.startTime)
    .sort((a, b) => b.startTime - a.startTime);

  let heavier: { name: string; now: Best; before: Best; gain: number } | undefined;
  let longer: { name: string; now: Best; before: Best; timed: boolean } | undefined;
  for (const ex of session.exercises) {
    const now = bestSet(ex);
    const before = bestBefore(history, ex.exerciseName.toLowerCase());
    if (!now || !before) continue;
    if (now.weight > before.weight && before.weight > 0) {
      const gain = now.weight / before.weight;
      if (!heavier || gain > heavier.gain) heavier = { name: ex.exerciseName, now, before, gain };
    } else if (now.weight === before.weight && now.reps > before.reps) {
      if (!longer || now.reps - before.reps > longer.now.reps - longer.before.reps) {
        longer = { name: ex.exerciseName, now, before, timed: isTimed(ex) };
      }
    }
  }

  if (heavier) {
    const { name, now, before } = heavier;
    const weeks = weeksSinceIncrease(history, name.toLowerCase(), session.startTime);
    return {
      title: `${name}: ${formatLoad(now.weight, unit)}, up from ${formatLoad(before.weight, unit)}`,
      detail:
        weeks === undefined ? "Your first increase on this one" : weeks >= 2 ? `Your first increase in ${weeks} weeks` : undefined,
      short: `${name} +${formatLoad(now.weight - before.weight, unit)}`,
    };
  }
  if (longer) {
    const { name, now, before, timed } = longer;
    const what = timed ? "seconds" : "reps";
    return {
      title: `${name}: ${now.reps} ${what}, up from ${before.reps}`,
      detail: now.weight > 0 ? `At the same ${formatLoad(now.weight, unit)}` : undefined,
      short: `${name} +${now.reps - before.reps} ${now.reps - before.reps === 1 ? what.slice(0, -1) : what}`,
    };
  }
  if (history.length === 0) {
    return { title: "Your first workout is in", detail: "Next time starts from today's numbers", short: "First workout" };
  }
  if (
    history.length >= LONGEST_MIN_HISTORY &&
    session.durationSeconds <= LONGEST_MAX_SECONDS &&
    history.every((s) => session.durationSeconds > s.durationSeconds + 60)
  ) {
    return { title: "Your longest workout yet", short: "Longest yet" };
  }
  return null;
}

/** The weight an exercise line shows: the plan's next target, else last time's. */
export function lineWeight(
  ex: { exerciseName: string; nextWeightKg?: number },
  history: readonly WorkoutSession[],
): number | undefined {
  return ex.nextWeightKg ?? lastPerformance(history, ex.exerciseName)?.weight;
}

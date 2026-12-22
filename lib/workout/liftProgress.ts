import { DAY_MS } from "@/shared/math";
import type { WeightUnit } from "@/shared/domain";
import { formatLoad, isTimed } from "./loads";
import { isSetLogged, type WorkoutSession } from "./sessionTypes";

const WEEK_MS = 7 * DAY_MS;

export type LiftPoint = { at: number; weight: number; reps: number };
export type LiftKind = "weight" | "reps" | "seconds";
export type Lift = { name: string; kind: LiftKind; points: LiftPoint[] };

/** Names of the exercises logged in the most workouts, most first. */
export function mainLifts(history: readonly WorkoutSession[], take = 6): string[] {
  const counts = new Map<string, { name: string; count: number }>();
  for (const session of history) {
    const names = new Map(
      session.exercises.filter((ex) => ex.sets.some(isSetLogged)).map((ex) => [ex.exerciseName.toLowerCase(), ex.exerciseName]),
    );
    for (const [key, name] of names) {
      const seen = counts.get(key);
      counts.set(key, { name: seen?.name ?? name, count: (seen?.count ?? 0) + 1 });
    }
  }
  return [...counts.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, take)
    .map((c) => c.name);
}

/** An exercise's best set in each workout since `since`, oldest first. */
export function liftProgress(history: readonly WorkoutSession[], name: string, since: number): Lift {
  const key = name.toLowerCase();
  let timed = false;
  const points: LiftPoint[] = [];
  for (const session of history) {
    const ex = session.exercises.find((e) => e.exerciseName.toLowerCase() === key);
    if (!ex) continue;
    timed ||= isTimed(ex);
    if (session.startTime < since) continue;
    const best = ex.sets
      .filter((s) => isSetLogged(s) && s.type !== "warmup")
      .sort((a, b) => b.weight - a.weight || b.reps - a.reps)
      .at(0);
    if (best) points.push({ at: session.startTime, weight: best.weight, reps: best.reps });
  }
  points.sort((a, b) => a.at - b.at);
  const kind = points.some((p) => p.weight > 0) ? "weight" : timed ? "seconds" : "reps";
  return { name, kind, points };
}

export const liftValue = (kind: LiftKind, point: LiftPoint) => (kind === "weight" ? point.weight : point.reps);

/** The heaviest set, or the longest one for exercises without weight. */
export function bestPoint({ points }: Lift): LiftPoint | undefined {
  return [...points].sort((a, b) => b.weight - a.weight || b.reps - a.reps).at(0);
}

const amount = (kind: LiftKind, value: number, unit: WeightUnit) =>
  kind === "weight" ? formatLoad(value, unit) : kind === "seconds" ? `${value} sec` : value === 1 ? "1 rep" : `${value} reps`;

const e1rm = (point: LiftPoint) => point.weight * (1 + point.reps / 30);

/** One sentence on where a lift is going. */
export function liftTrendNote({ kind, points }: Lift, unit: WeightUnit): string {
  const first = points.at(0);
  const last = points.at(-1);
  if (!first || !last || points.length < 3 || last.at - first.at < WEEK_MS) {
    return "Log it a few more times to see where it's going.";
  }
  const weeks = Math.max(1, Math.round((last.at - first.at) / WEEK_MS));
  const span = weeks === 1 ? "1 week" : `${weeks} weeks`;
  const change = liftValue(kind, last) - liftValue(kind, first);
  if (kind === "weight") {
    if (change > 0) return `Up ${amount(kind, change, unit)} in ${span}. Steady, keep going.`;
    if (change === 0 && last.reps !== first.reps) {
      const repDiff = last.reps - first.reps;
      return repDiff > 0
        ? `Up ${amount("reps", repDiff, unit)} at ${formatLoad(last.weight, unit)} in ${span}. Steady, keep going.`
        : "A dip is normal. Sleep and food often explain it.";
    }
    if (change < 0 && e1rm(last) > e1rm(first)) {
      return `Holding steady on strength in ${span} with more reps. Keep going.`;
    }
    if (change < 0) return "A dip is normal. Sleep and food often explain it.";
    return `Holding steady for ${span}. Try one more rep next time.`;
  }
  if (change > 0) return `Up ${amount(kind, change, unit)} in ${span}. Steady, keep going.`;
  if (change < 0) return "A dip is normal. Sleep and food often explain it.";
  return `Holding steady for ${span}. Try one more rep next time.`;
}

/** Workouts a week since `since`, or since the first one if that's later; null without any. */
export function workoutsPerWeek(history: readonly WorkoutSession[], since: number, now: number): number | null {
  const times = history.map((s) => s.startTime).filter((t) => t >= since);
  if (times.length === 0) return null;
  const weeks = Math.max(1, (now - Math.min(...times)) / WEEK_MS);
  return Math.round((times.length / weeks) * 10) / 10;
}

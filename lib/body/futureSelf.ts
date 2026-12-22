import { DAY_MS } from "@/shared/math";
import { getLookForFat } from "@/shared/body/assessBody";
import { weightOnDate } from "@/shared/nutrition/planTime";
import type { PhysiqueArchetypeKey, ProfileData } from "@/shared/domain";

/** Share of each kilo lost that is fat, with enough protein; and of each kilo gained. */
const FAT_SHARE_LOST = 0.75;
const FAT_SHARE_GAINED = 0.5;
/** Checked once a week along the path. */
const STEP_DAYS = 7;
/** Longest path drawn. */
const MAX_WEEKS = 156;

export type FutureStep = { weightKg: number; at: number; look: PhysiqueArchetypeKey };

/** Body fat after moving from `startKg` (at `startFat` %) to `kg`. */
export function bodyFatAt(startKg: number, startFat: number, kg: number): number {
  const fatKg = (startKg * startFat) / 100;
  const change = kg - startKg;
  const nextFat = fatKg + change * (change < 0 ? FAT_SHARE_LOST : FAT_SHARE_GAINED);
  return Math.max(3, (nextFat / kg) * 100);
}

/**
 * The point a share (0 to 1) of the way along the path: the weight between
 * today and the goal, when the plan gets there, and the last real picture
 * passed on the way.
 */
export function futureSelfAt(steps: readonly FutureStep[], share: number): FutureStep {
  const first = steps[0];
  const last = steps[steps.length - 1];
  const weightKg = Math.round((first.weightKg + (last.weightKg - first.weightKg) * Math.min(1, Math.max(0, share))) * 10) / 10;
  const isDown = last.weightKg < first.weightKg;
  const passed = steps.filter((s) => (isDown ? s.weightKg >= weightKg : s.weightKg <= weightKg));
  const from = passed.at(-1) ?? first;
  const to = steps[Math.min(steps.length - 1, steps.indexOf(from) + 1)];
  const span = to.weightKg - from.weightKg;
  const at = span === 0 ? from.at : from.at + ((weightKg - from.weightKg) / span) * (to.at - from.at);
  return { weightKg, at: Math.round(at), look: from.look };
}

/** How far along the path a step is, 0 to 1. */
export function shareOf(steps: readonly FutureStep[], step: FutureStep): number {
  const first = steps[0];
  const span = steps[steps.length - 1].weightKg - first.weightKg;
  return span === 0 ? 0 : (step.weightKg - first.weightKg) / span;
}

/**
 * The look along the weight path, for "You at your goal": today, each point
 * where the body moves into the next real picture band, and the goal. Only
 * band pictures that exist; no invented in-betweens. One step when keeping
 * weight; the goal alone once it's reached.
 */
export function futureSelfSteps(input: {
  data: Pick<ProfileData, "sex" | "weight" | "phases" | "goalReachedAt">;
  /** Current trend weight and body fat estimate (assessBody). */
  nowKg: number;
  bodyFat: number;
  /** When the plan's current path started (phaseStartedAt), and now. */
  start: number;
  now: number;
}): FutureStep[] {
  const { data, nowKg, bodyFat, now } = input;
  const today: FutureStep = { weightKg: nowKg, at: now, look: getLookForFat(data.sex, bodyFat) };
  const phases = data.phases ?? [];
  const goalKg = phases.at(-1)?.targetWeight;
  if (data.goalReachedAt !== undefined || goalKg === undefined || Math.abs(goalKg - nowKg) < 0.5) return [today];

  const steps: FutureStep[] = [today];
  let last = today.look;
  for (let week = 1; week <= MAX_WEEKS; week++) {
    const at = now + week * STEP_DAYS * DAY_MS;
    const planned = weightOnDate({ weight: data.weight, phases }, input.start, at);
    if (planned === undefined) break;
    const kg = Math.round(planned * 10) / 10;
    const look = getLookForFat(data.sex, bodyFatAt(nowKg, bodyFat, kg));
    const reached = Math.abs(kg - goalKg) < 0.05;
    if (look !== last || reached) {
      steps.push({ weightKg: kg, at, look });
      last = look;
    }
    if (reached) break;
  }
  return steps;
}

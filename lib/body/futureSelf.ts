import { getLookForFat } from "@/lib/body/assessBody";
import { weightOnDate } from "@/shared/nutrition/planTime";
import type { PhysiqueArchetypeKey, ProfileData } from "@/shared/domain";

/** Share of each kilo lost that is fat, with enough protein; and of each kilo gained. */
const FAT_SHARE_LOST = 0.75;
const FAT_SHARE_GAINED = 0.5;
const DAY_MS = 86_400_000;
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

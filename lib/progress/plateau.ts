import { DAY_MS } from "@/shared/math";
import type { WeightUnit } from "@/shared/domain";
import { trendWeightAt } from "./trendWeight";

/** Shortest stall reported, and the window it's measured over. */
const MIN_DAYS = 10;
const MAX_DAYS = 14;
/** Trend movement under this, in kg, is a plateau. */
const STILL_KG = 0.3;
/** Weigh-ins needed in the window to judge it. */
const MIN_WEIGH_INS = 4;

export type Plateau = { days: number; aroundKg: number };

/**
 * A weight-loss plateau: the 7-day trend has moved less than 0.3 kg over at
 * least the last 10 days (up to 14), with enough weigh-ins, and the user
 * logged food on most of those days. Null otherwise.
 */
export function detectPlateau(input: {
  weighIns: readonly { at: number; kg: number }[];
  now: number;
  goal: string | undefined;
  /** Days in the window with food logged. */
  loggedDays: number;
  phaseStartedAt?: number;
  goalReachedAt?: number;
  isMaternity?: boolean;
  hasLifestyleCondition?: boolean;
  isWaterDay?: (at: number) => boolean;
}): Plateau | null {
  if (input.goal !== "lose") return null;
  if (input.isMaternity || input.goalReachedAt !== undefined) return null;
  const coldStartDays = input.hasLifestyleCondition ? 21 : 14;
  if (input.phaseStartedAt !== undefined && input.now - input.phaseStartedAt < coldStartDays * DAY_MS) {
    return null;
  }

  const usable = input.isWaterDay
    ? input.weighIns.filter((w) => !input.isWaterDay?.(w.at))
    : input.weighIns;
  const nowTrend = trendWeightAt(usable, input.now);
  if (nowTrend === undefined) return null;

  let days = 0;
  for (let d = MIN_DAYS; d <= MAX_DAYS; d++) {
    const then = trendWeightAt(usable, input.now - d * DAY_MS);
    if (then === undefined || Math.abs(nowTrend - then) >= STILL_KG) break;
    days = d;
  }
  if (days === 0) return null;

  const inWindow = usable.filter((w) => w.at > input.now - days * DAY_MS && w.at <= input.now).length;
  if (inWindow < MIN_WEIGH_INS || input.loggedDays < Math.ceil(days / 2)) return null;
  return { days, aroundKg: nowTrend };
}

/** The plateau note; mentions water before a period when the cycle log says one is near. */
export function plateauNote(periodNear: boolean, unit: WeightUnit): string {
  const note = `Water shifts of up to ${unit === "lbs" ? "3 lbs" : "1.5 kg"} can hide fat loss for 2 to 3 weeks`;
  return periodNear ? `${note}, especially before your period.` : `${note}.`;
}

/** "Eat 100 kcal less": the new daily target, never under the floor. Null when already at it. */
export function plateauTrim(calories: number, floor: number): { from: number; to: number } | null {
  const to = Math.max(floor, calories - 100);
  return to < calories ? { from: calories, to } : null;
}

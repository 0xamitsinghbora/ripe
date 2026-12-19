import { DAY_MS } from "@/shared/math";

/** Prep is planned a week ahead, so older ticks can't be on screen any more. */
const KEEP_MS = 10 * DAY_MS;

/** Prep that is done, by key, with when it was ticked. */
export type PrepTicks = Record<string, number>;

/** The ticks with one turned on or off, and old ones dropped. */
export function withPrepTick(ticks: PrepTicks, key: string, isDone: boolean, now: number): PrepTicks {
  const kept = Object.entries(ticks).filter(([k, at]) => k !== key && now - at < KEEP_MS);
  return Object.fromEntries(isDone ? [...kept, [key, now]] : kept);
}

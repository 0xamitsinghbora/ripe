import { addLocalDays } from "@/lib/progress/streaks";
import type { PlanPause } from "@/shared/nutrition/dayTargets";

/** Longest pause offered. */
export const MAX_PAUSE_DAYS = 28;

export type RestartChoice = { kind: "in_3_days" } | { kind: "monday" } | { kind: "date"; day: number };

/**
 * The day the plan restarts (local midnight), from the user's choice; never
 * later than 4 weeks and never today or earlier.
 */
export function restartDay(choice: RestartChoice, today: number): number {
  let day: number;
  if (choice.kind === "in_3_days") day = addLocalDays(today, 3);
  else if (choice.kind === "monday") {
    const weekday = new Date(today).getDay();
    day = addLocalDays(today, ((8 - weekday) % 7) || 7);
  } else day = choice.day;
  const latest = addLocalDays(today, MAX_PAUSE_DAYS);
  const earliest = addLocalDays(today, 1);
  return Math.min(latest, Math.max(earliest, day));
}

/** Every paused day from the start up to (not including) `until` or `today`, whichever is first. */
export function pausedDaysSoFar(pause: PlanPause, today: number): number[] {
  const end = Math.min(pause.until, addLocalDays(today, 1));
  const days: number[] = [];
  for (let d = pause.from; d < end; d = addLocalDays(d, 1)) days.push(d);
  return days;
}

/** True once the restart day has come: the plan turns itself back on. */
export function pauseIsOver(pause: PlanPause | undefined, today: number): pause is PlanPause {
  return pause !== undefined && today >= pause.until;
}

/**
 * Calories that hold weight steady while paused: the measured burn when the
 * check-in has one, else the target with the goal's usual gap taken back.
 */
export function maintenanceFor(input: { burnKcal?: number; targetKcal: number; goal?: string }): number {
  if (input.burnKcal && input.burnKcal > 0) return Math.round(input.burnKcal / 10) * 10;
  const offset = input.goal === "lose" ? 500 : input.goal === "gain" ? -300 : 0;
  return Math.round((input.targetKcal + offset) / 10) * 10;
}

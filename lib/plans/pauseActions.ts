import { AppState } from "react-native";
import { readLastCheckInRecalibration } from "@/lib/api/client";
import { clearPlanPause, getDayTargets, setPlanPause } from "@/lib/db/repositories/dayTargetRepository";
import { getProfile } from "@/lib/db/repositories/profileRepository";
import { addSkippedDays, getSkippedDays } from "@/lib/db/repositories/skippedDaysRepository";
import { dayOf } from "@/lib/progress/streaks";
import { readJson, writeJson } from "@/lib/storage/mmkv";
import { dayRollover } from "@/shared/domain";
import { isPaused, type PauseReason } from "@/shared/nutrition/dayTargets";
import { maintenanceFor, pauseIsOver, pausedDaysSoFar, restartDay, type RestartChoice } from "./planPause";

/** The day a pause ended on its own, so Today can say "Welcome back. Your plan is on again." */
export const PAUSE_ENDED_KEY = "plan_pause_ended_on";

const today = (now: number) => dayOf(now, dayRollover(getProfile().data));

/** Calories a day while paused: what keeps the weight where it is. */
export function pauseKcal(): number {
  const { targets, data } = getProfile();
  return maintenanceFor({
    burnKcal: readLastCheckInRecalibration()?.burn?.kcal,
    targetKcal: targets.calories,
    goal: data?.goal,
  });
}

/** Whether the plan is paused today. */
export function isPlanPaused(now = Date.now()): boolean {
  return isPaused(getDayTargets().pause, today(now));
}

/** Pauses the plan from today: target at maintenance, reminders off, streak frozen. */
export function startPlanPause(reason: PauseReason, restart: RestartChoice, now = Date.now()): void {
  const day = today(now);
  setPlanPause({
    from: day,
    until: restartDay(restart, day),
    reason,
    maintenanceKcal: pauseKcal(),
  });
}

/** Ends the pause now (or on its own day): its days stay skipped for the streak. */
export function endPlanPause(now = Date.now()): void {
  const pause = getDayTargets().pause;
  if (!pause) return;
  const day = today(now);
  // Today counts as a normal day again.
  addSkippedDays(pausedDaysSoFar(pause, day).filter((d) => d < day));
  clearPlanPause();
}

/** Call at launch and on return: turns the plan back on once the restart day comes. True when it did. */
export function resumeIfPauseOver(now = Date.now()): boolean {
  const pause = getDayTargets().pause;
  const day = today(now);
  if (!pauseIsOver(pause, day)) return false;
  addSkippedDays(pausedDaysSoFar(pause, day));
  clearPlanPause();
  writeJson(PAUSE_ENDED_KEY, day);
  return true;
}

/** True on the day a pause ended on its own: show the welcome-back card. */
export function pauseEndedToday(now = Date.now()): boolean {
  return readJson<number | null>(PAUSE_ENDED_KEY, null) === today(now);
}

/** Every day the streak passes over: past breaks, finished pauses, and the current pause so far. */
export function skippedDaySet(now = Date.now()): Set<number> {
  const pause = getDayTargets().pause;
  return new Set([...getSkippedDays(), ...(pause ? pausedDaysSoFar(pause, today(now)) : [])]);
}

/** Turns the plan back on when its restart day comes: at launch and on return to the app. */
export function startPlanPauseWatcher(): () => void {
  resumeIfPauseOver();
  const sub = AppState.addEventListener("change", (state) => {
    if (state === "active") resumeIfPauseOver();
  });
  return () => {
    sub.remove();
  };
}

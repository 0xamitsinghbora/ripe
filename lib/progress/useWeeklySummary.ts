import { useMemo, useSyncExternalStore } from "react";
import { useWorkoutSession } from "@/context/WorkoutSessionContext";
import { useAllMeals, useProfile, useWeighIns } from "@/lib/db/hooks";
import { DAILY_INPUTS_PREFIX, getDailyInputsRange } from "@/lib/db/repositories/dailyInputsRepository";
import { getFirstDayOfWeek } from "@/lib/db/repositories/settingsRepository";
import { storage } from "@/lib/storage/mmkv";
import { dayRollover, type DailyInputEntry, type TapeEntry } from "@/shared/domain";
import { DAY_MS } from "@/shared/math";
import { buildWeeklySummary, type WeeklySummaryResult } from "@/shared/progress/weeklySummary";

const NO_MEASUREMENTS: TapeEntry[] = [];

let dailyInputsVersion = 0;
let listenerAttached = false;
const dailyInputsListeners = new Set<() => void>();

function subscribeDailyInputs(onChange: () => void): () => void {
  if (!listenerAttached) {
    listenerAttached = true;
    storage.addOnValueChangedListener((key) => {
      if (!key.startsWith(DAILY_INPUTS_PREFIX)) return;
      dailyInputsVersion += 1;
      for (const listener of dailyInputsListeners) listener();
    });
  }
  dailyInputsListeners.add(onChange);
  return () => {
    dailyInputsListeners.delete(onChange);
  };
}

function getDailyInputsVersion(): number {
  return dailyInputsVersion;
}

function readDailyInputsSnapshot(startMs: number, endMs: number, _version: number): DailyInputEntry[] {
  return getDailyInputsRange(startMs, endMs);
}

/** Computes the 52-week Fitness OS rollup in a single memoized pass. */
export default function useWeeklySummary(now: number, maxWeeks = 52): WeeklySummaryResult {
  const meals = useAllMeals();
  const weighIns = useWeighIns();
  const { workoutHistory } = useWorkoutSession();
  const profile = useProfile();
  const rollover = dayRollover(profile.data);
  const measurements = profile.measurements ?? NO_MEASUREMENTS;
  const weekStartsOn = getFirstDayOfWeek();
  // Subscribe to monthly `daily_inputs_YYYY-MM` bucket updates so fresh
  // Health Connect syncs or manual overrides refresh the open summary screen.
  const version = useSyncExternalStore(subscribeDailyInputs, getDailyInputsVersion);

  return useMemo(() => {
    const startMs = now - maxWeeks * 7 * DAY_MS;
    const dailyInputs = readDailyInputsSnapshot(startMs, now, version);
    const workoutTimes = workoutHistory.map((s) => s.startTime);
    return buildWeeklySummary({
      meals,
      weighIns,
      workoutTimes,
      dailyInputs,
      measurements,
      weekStartsOn,
      rolloverMinutes: rollover,
      now,
      maxWeeks,
    });
  }, [meals, weighIns, workoutHistory, measurements, weekStartsOn, rollover, now, maxWeeks, version]);
}

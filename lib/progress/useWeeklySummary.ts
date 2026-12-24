import { useMemo } from "react";
import { useWorkoutSession } from "@/context/WorkoutSessionContext";
import { useAllMeals, useProfile, useWeighIns } from "@/lib/db/hooks";
import { getDailyInputsRange } from "@/lib/db/repositories/dailyInputsRepository";
import { getFirstDayOfWeek } from "@/lib/db/repositories/settingsRepository";
import { dayRollover, type TapeEntry } from "@/shared/domain";
import { DAY_MS } from "@/shared/math";
import { buildWeeklySummary, type WeeklySummaryResult } from "@/shared/progress/weeklySummary";

const NO_MEASUREMENTS: TapeEntry[] = [];

/** Computes the 52-week Fitness OS rollup in a single memoized pass. */
export default function useWeeklySummary(now: number, maxWeeks = 52): WeeklySummaryResult {
  const meals = useAllMeals();
  const weighIns = useWeighIns();
  const { workoutHistory } = useWorkoutSession();
  const profile = useProfile();
  const rollover = dayRollover(profile.data);
  const measurements = profile.measurements ?? NO_MEASUREMENTS;
  const weekStartsOn = getFirstDayOfWeek();

  return useMemo(() => {
    const startMs = now - maxWeeks * 7 * DAY_MS;
    const dailyInputs = getDailyInputsRange(startMs, now);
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
  }, [meals, weighIns, workoutHistory, measurements, weekStartsOn, rollover, now, maxWeeks]);
}

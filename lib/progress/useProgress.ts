import { AppState } from "react-native";
import { useWorkoutSession } from "@/context/WorkoutSessionContext";
import { isWaterDay } from "@/lib/body/cycle";
import { useCycleLog } from "@/lib/body/cycleStore";
import { useAllMeals, useProfile, useWeighIns } from "@/lib/db/hooks";
import { getFirstDayOfWeek } from "@/lib/db/repositories/settingsRepository";
import { useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { getStreak, type Streak } from "./streaks";
import { skippedDaySet } from "@/lib/plans/pauseActions";
import { getWeeklyReport, type WeeklyReport } from "./weeklyReport";
import { addLocalDays, dayOf } from "./streaks";
import { dayRollover } from "@/shared/domain";

/** Re-reads the clock on each visit, and when the app comes back, so a screen left open notices a new day. */
export function useVisitTime(): number {
  const [now, setNow] = useState(() => Date.now());
  useFocusEffect(
    useCallback(() => {
      const read = () => {
        setNow(Date.now());
      };
      read();
      const sub = AppState.addEventListener("change", (state) => {
        if (state === "active") read();
      });
      return () => {
        sub.remove();
      };
    }, []),
  );
  return now;
}

export function useStreak(): Streak {
  const meals = useAllMeals();
  const rollover = dayRollover(useProfile().data);
  const now = useVisitTime();
  // Skipped days change only with a pause or a return from a break; a new visit picks them up.
  return useMemo(() => getStreak(meals, now, rollover, skippedDaySet(now)), [meals, now, rollover]);
}

/** The report for this week (`weeksAgo` 0) or an earlier one. */
export function useWeeklyReport(weeksAgo: number): WeeklyReport {
  const meals = useAllMeals();
  const { targets, data } = useProfile();
  const rollover = dayRollover(data);
  const weighIns = useWeighIns();
  const cycle = useCycleLog();
  const { workoutHistory } = useWorkoutSession();
  const now = useVisitTime();
  const weekStartsOn = getFirstDayOfWeek();
  const hideWater =
    data?.sex === "female" && cycle.enabled && cycle.hidesWaterDays !== false && data.menopauseStage !== "menopause";

  return useMemo(
    () =>
      getWeeklyReport({
        meals,
        targets,
        weighIns,
        workoutTimes: workoutHistory.map((s) => s.startTime),
        weekOf: addLocalDays(dayOf(now, rollover), -7 * weeksAgo),
        weekStartsOn,
        rolloverMinutes: rollover,
        now,
        skippedDays: skippedDaySet(now),
        isWaterDay: hideWater
          ? (at: number) => isWaterDay(at, cycle.periods, data.menopauseStage, cycle.usualCycleDays)
          : undefined,
      }),
    [meals, targets, weighIns, workoutHistory, now, weeksAgo, weekStartsOn, rollover, hideWater, cycle.periods, cycle.usualCycleDays, data?.menopauseStage],
  );
}

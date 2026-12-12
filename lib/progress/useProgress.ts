import { useWorkoutContext } from "@/context/WorkoutContext";
import { useAllMeals, useProfile } from "@/lib/db/hooks";
import { getFirstDayOfWeek } from "@/lib/db/repositories/settingsRepository";
import useBodyweightLogs from "@/lib/workout/hooks/bodyweight/useBodyweightLogs";
import { useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { getStreak, type Streak } from "./streaks";
import { getWeeklyReport, type WeeklyReport } from "./weeklyReport";
import { addLocalDays, dayOf } from "./streaks";

/** Re-reads the clock on each visit so a screen left open notices a new day. */
function useVisitTime(): number {
  const [now, setNow] = useState(() => Date.now());
  useFocusEffect(
    useCallback(() => {
      setNow(Date.now());
    }, []),
  );
  return now;
}

export function useStreak(): Streak {
  const meals = useAllMeals();
  const rollover = useProfile().data?.dayRolloverMinutes ?? 0;
  const now = useVisitTime();
  return useMemo(() => getStreak(meals, now, rollover), [meals, now, rollover]);
}

/** The report for this week (`weeksAgo` 0) or an earlier one. */
export function useWeeklyReport(weeksAgo: number): WeeklyReport {
  const meals = useAllMeals();
  const { targets, data } = useProfile();
  const rollover = data?.dayRolloverMinutes ?? 0;
  const logs = useBodyweightLogs("kg");
  const { workoutData } = useWorkoutContext();
  const now = useVisitTime();
  const weekStartsOn = getFirstDayOfWeek();

  return useMemo(
    () =>
      getWeeklyReport({
        meals,
        targets,
        weighIns: logs.map((l) => ({ at: l.date.getTime(), kg: l.bodyweight })),
        workoutTimes: workoutData.liftLogs.map((l) => l.date.getTime()),
        weekOf: addLocalDays(dayOf(now, rollover), -7 * weeksAgo),
        weekStartsOn,
        rolloverMinutes: rollover,
        now,
      }),
    [meals, targets, logs, workoutData.liftLogs, now, weeksAgo, weekStartsOn, rollover],
  );
}

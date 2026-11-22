import { useWorkoutContext } from "@/context/WorkoutContext";
import { first } from "@/lib/workout/utils/safeAccess";
import { eachWeekOfInterval, format, startOfWeek } from "date-fns";
import { getFirstDayOfWeek } from "@/lib/db/repositories/settingsRepository";

import { useMemo } from "react";

type Bucket = { sum: number; count: number };

export default function useWeeklyBodyweight(): Record<string, number | null> {
  const { workoutData } = useWorkoutContext();
  const { bodyweightLogs } = workoutData;
  return useMemo(() => {
    const logs = [...bodyweightLogs].sort(
      (a, b) => a.date.getTime() - b.date.getTime()
    );
    const firstLog = first(logs);
    if (!firstLog) {
      return {};
    }
    const weekStartsOn = getFirstDayOfWeek();
    const startDate = startOfWeek(firstLog.date, { weekStartsOn });
    const endDate = new Date();
    const weeks = eachWeekOfInterval(
      { start: startDate, end: endDate },
      { weekStartsOn }
    );

    // Only weeks that actually contain logs get a bucket, so reads may miss.
    const bodyweightMap: Record<string, Bucket | undefined> = {};
    logs.forEach(({ date, bodyweight }) => {
      const key = format(startOfWeek(date, { weekStartsOn }), "yyyy-MM-dd");
      const bucket = bodyweightMap[key] ?? { sum: 0, count: 0 };
      bucket.sum += bodyweight;
      bucket.count += 1;
      bodyweightMap[key] = bucket;
    });

    const result: Record<string, number | null> = {};
    weeks.forEach((weekStart) => {
      const key = format(weekStart, "yyyy-MM-dd");
      const data = bodyweightMap[key];
      result[key] = data ? data.sum / data.count : null;
    });
    return result;
  }, [bodyweightLogs]);
}

import { useWorkoutContext } from "@/context/WorkoutContext";
import { first } from "@/lib/workout/utils/safeAccess";
import { eachMonthOfInterval, format, startOfMonth } from "date-fns";

import { useMemo } from "react";

type Bucket = { sum: number; count: number };

export default function useMonthlyBodyweight(): Record<string, number | null> {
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
    const startDate = startOfMonth(firstLog.date);
    const endDate = new Date();
    const months = eachMonthOfInterval({ start: startDate, end: endDate });

    // Only months that actually contain logs get a bucket, so reads may miss.
    const bodyweightMap: Record<string, Bucket | undefined> = {};
    logs.forEach(({ date, bodyweight }) => {
      const key = format(startOfMonth(date), "yyyy-MM-dd");
      const bucket = bodyweightMap[key] ?? { sum: 0, count: 0 };
      bucket.sum += bodyweight;
      bucket.count += 1;
      bodyweightMap[key] = bucket;
    });

    const result: Record<string, number | null> = {};
    months.forEach((monthStart) => {
      const key = format(monthStart, "yyyy-MM-dd");
      const data = bodyweightMap[key];
      result[key] = data ? data.sum / data.count : null;
    });
    return result;
  }, [bodyweightLogs]);
}

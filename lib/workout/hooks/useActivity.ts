import { useWorkoutContext } from "@/context/WorkoutContext";
import { first } from "@/lib/workout/utils/safeAccess";
import { WorkoutData } from "@/zod/schemas/workout/WorkoutDataSchema";
import { eachDayOfInterval, formatISO } from "date-fns";
import { useMemo } from "react";

type LiftEntry = WorkoutData["liftLogs"][number] & { type: "lift" };
type WeightEntry = WorkoutData["bodyweightLogs"][number] & { type: "bodyweight" };
type CombinedEntry = LiftEntry | WeightEntry;

export type ActivityEntry = {
  date: Date;
  logs: CombinedEntry[];
};

export type LogType = CombinedEntry;

export function useActivity(): ActivityEntry[] {
  const { workoutData } = useWorkoutContext();

  return useMemo(() => {
    const allLogs: CombinedEntry[] = [
      ...workoutData.liftLogs.map((log) => ({ ...log, type: "lift" as const })),
      ...workoutData.bodyweightLogs.map((log) => ({
        ...log,
        type: "bodyweight" as const,
      })),
    ];

    const firstLog = first(allLogs);
    if (!firstLog) {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      return [{ date: today, logs: [] }];
    }

    // Sparse: only days that actually have logs get a bucket.
    const byDate = allLogs.reduce<Record<string, CombinedEntry[] | undefined>>(
      (acc, entry) => {
        const key = formatISO(entry.date, { representation: "date" });
        const bucket = acc[key] ?? [];
        bucket.push(entry);
        acc[key] = bucket;
        return acc;
      },
      {}
    );

    const minDate = allLogs.reduce(
      (min, entry) => (entry.date < min ? entry.date : min),
      firstLog.date
    );
    const start = new Date(minDate);
    start.setHours(0, 0, 0, 0);
    const end = new Date();
    end.setHours(0, 0, 0, 0);

    const days = eachDayOfInterval({ start, end });

    return days.map((day: Date) => {
      const key = formatISO(day, { representation: "date" });
      return { date: day, logs: byDate[key] ?? [] };
    });
  }, [workoutData.liftLogs, workoutData.bodyweightLogs]);
}

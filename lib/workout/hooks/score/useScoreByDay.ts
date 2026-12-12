import { useWorkoutContext } from "@/context/WorkoutContext";
import calculateOneRepMax from "@/lib/workout/lift/calculateOneRepMax";
import calculateScore from "@/lib/workout/lift/calculateScore";
import resolveBodyweight from "@/lib/workout/lift/resolveBodyweight";
import { first } from "@/lib/workout/utils/safeAccess";
import { eachDayOfInterval, format } from "date-fns";

export type ScoreEntry = { score: number; oneRepMax: number };

/** Keyed by `yyyy-MM-dd`. Sparse: only days with at least one set appear. */
export type ScoresByDay = Record<string, ScoreEntry[] | undefined>;

type Set = { weight: number; reps: number };

export default function useScoreByDay(exerciseId?: string): ScoresByDay {
  const { workoutData } = useWorkoutContext();

  if (!exerciseId) {
    return {};
  }

  const { liftLogs, bodyweightLogs } = workoutData;
  const filteredLogs = liftLogs.filter((log) => log.exercise.id === exerciseId);
  const logs = filteredLogs.sort((a, b) => a.date.getTime() - b.date.getTime());

  const firstLog = first(logs);
  if (!firstLog) {
    return {};
  }

  const days = eachDayOfInterval({ start: firstLog.date, end: new Date() });

  // Sparse: most days have no weigh-in.
  const bodyweightMap: Record<string, number | undefined> = {};
  bodyweightLogs
    .sort((a, b) => a.date.getTime() - b.date.getTime())
    .forEach(({ date, bodyweight }) => {
      bodyweightMap[format(date, "yyyy-MM-dd")] = bodyweight;
    });
  const weighIns = bodyweightLogs
    .map(({ date, bodyweight }) => ({ date, weight: bodyweight }))
    .sort((a, b) => a.date.getTime() - b.date.getTime());

  // Sparse: only training days appear.
  const logsByDay: Record<string, Set[] | undefined> = {};
  logs.forEach(({ weight, reps, date }) => {
    const key = format(date, "yyyy-MM-dd");
    const sets = logsByDay[key] ?? [];
    sets.push({ weight, reps });
    logsByDay[key] = sets;
  });

  const result: ScoresByDay = {};

  days.forEach((day) => {
    const key = format(day, "yyyy-MM-dd");
    const dayLogs = logsByDay[key];
    if (!dayLogs || dayLogs.length === 0) {
      return;
    }

    const bodyweight = resolveBodyweight({
      day,
      logged: bodyweightMap[key],
      weighIns,
    });

    result[key] = dayLogs.map(({ weight, reps }) => ({
      score: calculateScore({ weight, reps, bodyweight }),
      oneRepMax: calculateOneRepMax({ weight, reps }),
    }));
  });

  return result;
}

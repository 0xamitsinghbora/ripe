import { useWorkoutContext } from "@/context/WorkoutContext";
import calculateOneRepMax from "@/lib/workout/lift/calculateOneRepMax";
import calculateScore from "@/lib/workout/lift/calculateScore";
import resolveBodyweight from "@/lib/workout/lift/resolveBodyweight";
import { first } from "@/lib/workout/utils/safeAccess";
import type { ScoreEntry } from "@/lib/workout/hooks/score/useScoreByDay";
import { eachDayOfInterval, format } from "date-fns";

/** Scores for one day, keyed by exercise id. Dense over the day's exercises. */
export type ExerciseScores = Record<string, ScoreEntry[]>;

/** Keyed by `yyyy-MM-dd`. Sparse: only days with logged sets appear. */
export type GlobalScoresByDay = Record<string, ExerciseScores | undefined>;

type Set = { weight: number; reps: number };

export default function useGlobalScoreByDay(): GlobalScoresByDay {
  const { workoutData } = useWorkoutContext();

  const { liftLogs, bodyweightLogs } = workoutData;
  const logs = liftLogs.sort((a, b) => a.date.getTime() - b.date.getTime());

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

  // Sparse at both levels while being built up from the log list.
  const logsByDay: Record<
    string,
    Record<string, Set[] | undefined> | undefined
  > = {};
  logs.forEach(({ weight, reps, date, exercise }) => {
    const key = format(date, "yyyy-MM-dd");
    const byExercise = logsByDay[key] ?? {};
    const sets = byExercise[exercise.id] ?? [];
    sets.push({ weight, reps });
    byExercise[exercise.id] = sets;
    logsByDay[key] = byExercise;
  });

  const result: GlobalScoresByDay = {};

  days.forEach((day) => {
    const key = format(day, "yyyy-MM-dd");
    const byExercise = logsByDay[key];
    if (!byExercise) {
      return;
    }

    const bodyweight = resolveBodyweight({
      day,
      logged: bodyweightMap[key],
      weighIns,
    });

    const scores: ExerciseScores = {};
    for (const [exerciseId, sets] of Object.entries(byExercise)) {
      if (!sets) {
        continue;
      }
      scores[exerciseId] = sets.map(({ weight, reps }) => ({
        score: calculateScore({ weight, reps, bodyweight }),
        oneRepMax: calculateOneRepMax({ weight, reps }),
      }));
    }

    if (Object.keys(scores).length > 0) {
      result[key] = scores;
    }
  });

  return result;
}

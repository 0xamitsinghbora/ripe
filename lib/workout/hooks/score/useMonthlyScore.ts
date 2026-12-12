import { eachMonthOfInterval, startOfMonth, format, parseISO } from "date-fns";
import { DataType } from "./useDailyScore";
import useScoreByDay, {
  type ScoreEntry,
} from "@/lib/workout/hooks/score/useScoreByDay";
import { first } from "@/lib/workout/utils/safeAccess";

import { useMemo } from "react";

export default function useMonthlyScore(exerciseId?: string): DataType {
  const scoresByDay = useScoreByDay(exerciseId);
  return useMemo(() => {
    if (!exerciseId) {
      return { oneRepMax: {}, score: {} };
    }
    const dayKeys = Object.keys(scoresByDay);

    const dates = dayKeys
      .map((day) => parseISO(day))
      .sort((a, b) => a.getTime() - b.getTime());
    const firstDate = first(dates);
    if (!firstDate) {
      return { oneRepMax: {}, score: {} };
    }

    const startDate = startOfMonth(firstDate);
    const endDate = new Date();
    const months = eachMonthOfInterval({ start: startDate, end: endDate });

    // Sparse: only months containing training days appear.
    const entriesByMonth: Record<string, ScoreEntry[] | undefined> = {};
    dayKeys.forEach((day) => {
      const monthStart = startOfMonth(parseISO(day));
      const monthKey = format(monthStart, "yyyy-MM-dd");
      const bucket = entriesByMonth[monthKey] ?? [];
      bucket.push(...(scoresByDay[day] ?? []));
      entriesByMonth[monthKey] = bucket;
    });

    const resultOneRepMax: Record<string, number | null> = {};
    const resultScore: Record<string, number | null> = {};
    months.forEach((monthStart) => {
      const key = format(monthStart, "yyyy-MM-dd");
      const entries = entriesByMonth[key] ?? [];
      if (entries.length > 0) {
        const totalOneRepMax = entries.reduce((sum, e) => sum + e.oneRepMax, 0);
        const totalScore = entries.reduce((sum, e) => sum + e.score, 0);
        resultOneRepMax[key] = totalOneRepMax / entries.length;
        resultScore[key] = totalScore / entries.length;
      } else {
        resultOneRepMax[key] = null;
        resultScore[key] = null;
      }
    });
    return { oneRepMax: resultOneRepMax, score: resultScore };
  }, [exerciseId, scoresByDay]);
}

import { eachWeekOfInterval, startOfWeek, format, parseISO } from "date-fns";
import { getFirstDayOfWeek } from "@/lib/db/repositories/settingsRepository";
import { DataType } from "./useDailyScore";
import useScoreByDay, {
  type ScoreEntry,
} from "@/lib/workout/hooks/score/useScoreByDay";
import { first } from "@/lib/workout/utils/safeAccess";

import { useMemo } from "react";

export default function useWeeklyScore(exerciseId?: string): DataType {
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

    const weekStartsOn = getFirstDayOfWeek();
    const startDate = startOfWeek(firstDate, { weekStartsOn });
    const endDate = new Date();
    const weeks = eachWeekOfInterval(
      { start: startDate, end: endDate },
      { weekStartsOn },
    );

    // Sparse: only weeks containing training days appear.
    const entriesByWeek: Record<string, ScoreEntry[] | undefined> = {};
    dayKeys.forEach((day) => {
      const weekStart = startOfWeek(parseISO(day), { weekStartsOn });
      const weekKey = format(weekStart, "yyyy-MM-dd");
      const bucket = entriesByWeek[weekKey] ?? [];
      bucket.push(...(scoresByDay[day] ?? []));
      entriesByWeek[weekKey] = bucket;
    });

    const resultOneRepMax: Record<string, number | null> = {};
    const resultScore: Record<string, number | null> = {};

    weeks.forEach((weekStart) => {
      const key = format(weekStart, "yyyy-MM-dd");
      const entries = entriesByWeek[key] ?? [];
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

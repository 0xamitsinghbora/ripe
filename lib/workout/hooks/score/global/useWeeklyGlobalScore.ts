import { useMemo } from "react";
import useGlobalScoreByDay from "./useGlobalScoreByDay";
import type { ScoreEntry } from "@/lib/workout/hooks/score/useScoreByDay";
import { first } from "@/lib/workout/utils/safeAccess";
import { eachWeekOfInterval, startOfWeek, format, parseISO } from "date-fns";
import { getFirstDayOfWeek } from "@/lib/db/repositories/settingsRepository";

type Bucket = { sum: number; count: number };

/** Accumulated score entries for one period, keyed by exercise id. */
type WeekBuckets = Record<string, ScoreEntry[] | undefined>;

export default function useWeeklyGlobalScore(
  alpha = 0.1,
  setThreshold = 2
): Record<string, number | null> {
  const globalByDay = useGlobalScoreByDay();
  return useMemo(() => {
    const dayKeys = Object.keys(globalByDay).sort();

    const dates = dayKeys
      .map((d) => parseISO(d))
      .sort((a, b) => a.getTime() - b.getTime());
    const firstDate = first(dates);
    if (!firstDate) return {};

    const weekStartsOn = getFirstDayOfWeek();
    const startDate = startOfWeek(firstDate, { weekStartsOn });
    const endDate = new Date();
    const weeks = eachWeekOfInterval(
      { start: startDate, end: endDate },
      { weekStartsOn }
    );

    // Sparse at both levels: only weeks with training days, and within a week
    // only the exercises actually trained.
    const entriesByWeek: Record<string, WeekBuckets | undefined> = {};
    dayKeys.forEach((day) => {
      const weekStart = startOfWeek(parseISO(day), { weekStartsOn });
      const weekKey = format(weekStart, "yyyy-MM-dd");
      const week: WeekBuckets = entriesByWeek[weekKey] ?? {};

      for (const [exId, entries] of Object.entries(globalByDay[day] ?? {})) {
        const bucket = week[exId] ?? [];
        bucket.push(...entries);
        week[exId] = bucket;
      }

      entriesByWeek[weekKey] = week;
    });

    const recency: Record<string, number> = {};
    const stats: Record<string, Bucket | undefined> = {};
    const result: Record<string, number | null> = {};

    weeks.forEach((weekStart) => {
      const key = format(weekStart, "yyyy-MM-dd");
      const exMap = entriesByWeek[key] ?? {};
      const items: { weight: number; score: number }[] = [];

      for (const [exId, entries] of Object.entries(exMap)) {
        if (!entries) continue;
        const count = entries.length;
        const sets = count >= setThreshold ? count : 0;
        const prevW = recency[exId] || 0;
        const W = alpha * sets + (1 - alpha) * prevW;

        recency[exId] = W;

        const S = entries.reduce((sum, e) => sum + e.score, 0) / entries.length;
        const prev = stats[exId] ?? { sum: 0, count: 0 };
        const avgPrev = prev.count > 0 ? prev.sum / prev.count : S;
        const norm = avgPrev > 0 ? S / avgPrev : 1;

        prev.sum += S;
        prev.count += 1;
        stats[exId] = prev;
        items.push({ weight: W, score: norm });
      }

      const totalW = items.reduce((sum, x) => sum + x.weight, 0);
      const globalScore = totalW
        ? (items.reduce((sum, x) => sum + x.score * x.weight, 0) / totalW) * 100
        : 0;

      result[key] = Object.keys(exMap).length > 0 ? globalScore : null;
    });
    return result;
  }, [globalByDay, alpha, setThreshold]);
}

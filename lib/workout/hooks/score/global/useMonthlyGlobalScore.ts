import { useMemo } from "react";
import useGlobalScoreByDay from "./useGlobalScoreByDay";
import type { ScoreEntry } from "@/lib/workout/hooks/score/useScoreByDay";
import { first } from "@/lib/workout/utils/safeAccess";
import { eachMonthOfInterval, startOfMonth, format, parseISO } from "date-fns";

type Bucket = { sum: number; count: number };

/** Accumulated score entries for one period, keyed by exercise id. */
type MonthBuckets = Record<string, ScoreEntry[] | undefined>;

export default function useMonthlyGlobalScore(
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

    const startDate = startOfMonth(firstDate);
    const endDate = new Date();
    const months = eachMonthOfInterval({ start: startDate, end: endDate });

    // Sparse at both levels: only months with training days, and within a month
    // only the exercises actually trained.
    const entriesByMonth: Record<string, MonthBuckets | undefined> = {};
    dayKeys.forEach((day) => {
      const monthStart = startOfMonth(parseISO(day));
      const monthKey = format(monthStart, "yyyy-MM-dd");
      const month: MonthBuckets = entriesByMonth[monthKey] ?? {};

      for (const [exId, entries] of Object.entries(globalByDay[day] ?? {})) {
        const bucket = month[exId] ?? [];
        bucket.push(...entries);
        month[exId] = bucket;
      }

      entriesByMonth[monthKey] = month;
    });

    const recency: Record<string, number> = {};
    const stats: Record<string, Bucket | undefined> = {};
    const result: Record<string, number | null> = {};

    months.forEach((monthStart) => {
      const key = format(monthStart, "yyyy-MM-dd");
      const exMap = entriesByMonth[key] ?? {};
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

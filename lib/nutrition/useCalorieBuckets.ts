import { useAllMeals } from "@/lib/db/hooks";
import { getFirstDayOfWeek } from "@/lib/db/repositories/settingsRepository";
import { bucketDaily } from "@/lib/workout/chart/rangeSeries";
import { eachDayOfInterval, format } from "date-fns";
import { useMemo } from "react";

/**
 * Calories eaten per day (finished meals only), gap-filled from the first
 * logged meal to today, plus weekly / monthly daily averages for charts.
 */
export default function useCalorieBuckets() {
  const meals = useAllMeals();
  const weekStartsOn = getFirstDayOfWeek();

  return useMemo(() => {
    const totals = new Map<string, number>();
    let first = Infinity;
    for (const meal of meals) {
      if (meal.status !== "done" || !meal.totalMacros) continue;
      const key = format(meal.createdAt, "yyyy-MM-dd");
      totals.set(key, (totals.get(key) ?? 0) + meal.totalMacros.calories);
      first = Math.min(first, meal.createdAt);
    }
    if (!Number.isFinite(first)) return { daily: {}, weekly: {}, monthly: {} };

    const daily: Record<string, number | null> = {};
    for (const day of eachDayOfInterval({ start: first, end: new Date() })) {
      const key = format(day, "yyyy-MM-dd");
      daily[key] = totals.get(key) ?? null;
    }
    return { daily, ...bucketDaily(daily, weekStartsOn) };
  }, [meals, weekStartsOn]);
}

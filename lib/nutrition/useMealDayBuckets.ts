import { useAllMeals } from "@/lib/db/hooks";
import { getFirstDayOfWeek } from "@/lib/db/repositories/settingsRepository";
import { gapFillAndBucketDaily } from "@/lib/workout/chart/rangeSeries";
import type { Meal } from "@/shared/domain";
import { useMemo } from "react";

type DoneMeal = Meal & { totalMacros: NonNullable<Meal["totalMacros"]> };

function localDayKey(ms: number): string {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = d.getMonth() + 1;
  const day = d.getDate();
  return `${y}-${m < 10 ? "0" : ""}${m}-${day < 10 ? "0" : ""}${day}`;
}

/**
 * Shared daily/weekly/monthly bucketing over finished meals from the first
 * logged meal to today.
 */
export default function useMealDayBuckets<Acc>(
  init: () => Acc,
  accumulate: (acc: Acc, meal: DoneMeal) => void,
  finalize: (acc: Acc) => number | null,
) {
  const meals = useAllMeals();
  const weekStartsOn = getFirstDayOfWeek();

  return useMemo(() => {
    const byDay = new Map<string, Acc>();
    let first = Infinity;
    for (const meal of meals) {
      if (meal.status !== "done" || !meal.totalMacros) continue;
      const done = meal as DoneMeal;
      const key = localDayKey(done.createdAt);
      let acc = byDay.get(key);
      if (acc === undefined) {
        acc = init();
        byDay.set(key, acc);
      }
      accumulate(acc, done);
      first = Math.min(first, done.createdAt);
    }
    return gapFillAndBucketDaily(
      first,
      (key) => {
        const acc = byDay.get(key);
        return acc === undefined ? null : finalize(acc);
      },
      weekStartsOn,
    );
  }, [meals, weekStartsOn, init, accumulate, finalize]);
}

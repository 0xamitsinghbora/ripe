import { useCallback } from "react";
import useMealDayBuckets from "./useMealDayBuckets";

type MacroKey = "calories" | "protein" | "carbs" | "fat";

/**
 * Per-day intake of one macro (finished meals only), gap-filled from the first
 * logged meal to today, plus weekly / monthly daily averages for charts.
 */
export default function useMacroBuckets(macro: MacroKey) {
  const init = useCallback(() => ({ total: 0 }), []);
  const accumulate = useCallback(
    (acc: { total: number }, meal: { totalMacros: Record<MacroKey, number> }) => {
      acc.total += meal.totalMacros[macro];
    },
    [macro],
  );
  const finalize = useCallback((acc: { total: number }) => acc.total, []);
  return useMealDayBuckets(init, accumulate, finalize);
}

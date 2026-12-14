import { useCallback } from "react";
import useMealDayBuckets from "./useMealDayBuckets";

/**
 * Per-day food quality score (0–100), weighted by each finished meal's
 * calories the same way as the day's summary (`calculateDayTotals`). Gap-filled
 * from the first logged meal to today, plus weekly / monthly averages.
 */
export default function useQualityBuckets() {
  const init = useCallback(() => ({ weighted: 0, kcal: 0 }), []);
  const accumulate = useCallback(
    (
      acc: { weighted: number; kcal: number },
      meal: { totalMacros: { calories: number }; totalMicros?: { score: number } },
    ) => {
      const kcal = meal.totalMacros.calories;
      if (kcal <= 0) return;
      acc.weighted += (meal.totalMicros?.score ?? 0) * kcal;
      acc.kcal += kcal;
    },
    [],
  );
  const finalize = useCallback(
    (acc: { weighted: number; kcal: number }) => (acc.kcal > 0 ? acc.weighted / acc.kcal : null),
    [],
  );
  return useMealDayBuckets(init, accumulate, finalize);
}

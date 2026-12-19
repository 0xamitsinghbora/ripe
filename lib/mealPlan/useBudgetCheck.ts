import { useEffect, useState } from "react";
import { checkMealPlanFeasibility, readCachedMealPlanFeasibility } from "@/lib/api/client";
import { getUserLocaleInfo } from "@/lib/units/localization";
import type { MealFeasibilityResult, MealPlanRequest } from "@/shared/api";

/** Wait for typing to stop before asking the server. */
const DEBOUNCE_MS = 300;

/** Whether the budget reaches the protein target. Null while unknown, offline, or when it does. */
export default function useBudgetCheck(request: Omit<MealPlanRequest, "locale">): MealFeasibilityResult | null {
  const key = JSON.stringify(request);
  const [answer, setAnswer] = useState<{ key: string; result: MealFeasibilityResult } | null>(null);

  useEffect(() => {
    let isCurrent = true;
    const { countryCode, currencySymbol, isIndianRegion } = getUserLocaleInfo();
    const full: MealPlanRequest = {
      ...(JSON.parse(key) as Omit<MealPlanRequest, "locale">),
      locale: { countryCode, currencySymbol, isIndianRegion },
    };
    const timer = setTimeout(() => {
      const cached = readCachedMealPlanFeasibility(full);
      (cached ? Promise.resolve(cached) : checkMealPlanFeasibility(full)).then(
        (result) => {
          if (isCurrent) setAnswer({ key, result });
        },
        () => {
          // Offline or busy: the plan itself still reports an over-budget week.
        },
      );
    }, DEBOUNCE_MS);
    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [key]);

  const result = answer?.key === key ? answer.result : null;
  return result && !result.feasible && result.dailyBudget !== undefined ? result : null;
}

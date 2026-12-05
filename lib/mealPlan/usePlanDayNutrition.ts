import { useMemo } from "react";
import { useProfile } from "@/lib/db/hooks";
import { planDayFor } from "@/lib/mealPlan/planDay";
import planDayTotals from "@/lib/mealPlan/planDayTotals";
import type { DietPlan } from "@/shared/plans";

/**
 * Today's plan day with its macro targets and its totals as Home shows them:
 * micros (quality, fibre, sugar, sodium) and the full nutrient set. Worked out
 * from today's meals, so a swap or the vegetarian day shows its own numbers.
 */
export default function usePlanDayNutrition(plan: DietPlan, date: Date) {
  const profile = useProfile();
  const day = planDayFor(plan, date);
  const targetMacros = plan.targetMacros ?? profile.targets;
  const totals = useMemo(() => planDayTotals(day.meals), [day.meals]);

  return { day, targetMacros, micros: totals.totalMicros, nutrients: totals.totalNutrients };
}

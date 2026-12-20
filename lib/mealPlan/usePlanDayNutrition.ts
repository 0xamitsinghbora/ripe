import { useMemo } from "react";
import { useProfile } from "@/lib/db/hooks";
import { planTargets } from "@/lib/mealPlan/dayPortions";
import { planDayAt, planDayFor, type PlanDayRef } from "@/lib/mealPlan/planDay";
import planDayTotals from "@/lib/mealPlan/planDayTotals";
import type { DietPlan } from "@/shared/plans";

/**
 * Today's plan day with its macro targets and its totals as Home shows them:
 * micros (quality, fibre, sugar, sodium) and the full nutrient set. Worked out
 * from the day's meals, so a swap or a meat-free day shows its own numbers.
 * `ref` shows another day of the week instead (the Diet tab's day strip).
 * Targets are the profile's current ones, which every weigh-in can move, so
 * the plan follows them without being made again; the plan's own are the fallback.
 */
export default function usePlanDayNutrition(plan: DietPlan, date: Date, ref?: PlanDayRef) {
  const profile = useProfile();
  const day = ref === undefined ? planDayFor(plan, date) : planDayAt(plan, ref);
  const targetMacros = planTargets(plan, profile.targets);
  const totals = useMemo(() => planDayTotals(day.meals), [day.meals]);

  return { day, targetMacros, micros: totals.totalMicros, nutrients: totals.totalNutrients };
}

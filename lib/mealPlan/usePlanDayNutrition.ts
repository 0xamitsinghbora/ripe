import { useMemo } from "react";
import { useProfile } from "@/lib/db/hooks";
import { planTargets } from "@/lib/mealPlan/dayPortions";
import { planDayAt, planDayFor, type PlanDayRef } from "@/lib/mealPlan/planDay";
import planDayTotals from "@/lib/mealPlan/planDayTotals";
import { withCalories } from "@/lib/nutrition/rebalanceMacros";
import { useDayCalorieTarget } from "@/lib/nutrition/useDayCalorieTarget";
import { dayRollover } from "@/shared/domain";
import { dayOf } from "@/shared/math";
import type { DietPlan } from "@/shared/plans";

/**
 * Today's plan day with its macro targets and its totals as Home shows them:
 * micros (quality, fibre, sugar, sodium) and the full nutrient set. Worked out
 * from the day's meals, so a swap or a meat-free day shows its own numbers.
 * `ref` shows another day of the week instead (the Diet tab's day strip).
 * Targets follow the profile's current targets and any day-level adjustment
 * (festival banking, craving trim, weekend banking, or pause).
 */
export default function usePlanDayNutrition(plan: DietPlan, date: Date, ref?: PlanDayRef) {
  const profile = useProfile();
  const day = ref === undefined ? planDayFor(plan, date) : planDayAt(plan, ref);
  const baseTargets = planTargets(plan, profile.targets);
  const dayStart = dayOf(date.getTime(), dayRollover(profile.data));
  const dayTarget = useDayCalorieTarget(dayStart);
  const adjustedKcal = Math.round(dayTarget.calories);
  const targetMacros =
    adjustedKcal > 0 && adjustedKcal !== Math.round(profile.targets.calories)
      ? withCalories({ ...baseTargets, calories: Math.round(profile.targets.calories) || adjustedKcal }, adjustedKcal)
      : baseTargets;
  const totals = useMemo(() => planDayTotals(day.meals), [day.meals]);

  return { day, targetMacros, dayTargetChange: dayTarget.change, micros: totals.totalMicros, nutrients: totals.totalNutrients };
}

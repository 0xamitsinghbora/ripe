import { getDayTargets } from "@/lib/db/repositories/dayTargetRepository";
import { getAllMeals } from "@/lib/db/repositories/mealRepository";
import { getProfile } from "@/lib/db/repositories/profileRepository";
import { calculateDayTotals } from "@/lib/nutrition/calculateDayTotals";
import { dayTargetOf } from "@/lib/nutrition/dayTarget";
import { formatFluidParts, getDailyHydration, getHydrationTarget } from "@/lib/nutrition/hydration";
import { dayOf, isLogged } from "@/lib/progress/streaks";
import { dayRollover, type Macros } from "@/shared/domain";
import { usualState, type UsualState } from "./usualState";

/** What the widgets show, read straight from storage (works in the headless task). */
export type WidgetSnapshot = {
  eaten: Macros;
  target: Macros;
  /** "1.2" of "2.5", in "L". */
  water: { total: string; target: string; unit: string };
  usual: UsualState;
};

export function readWidgetSnapshot(now = Date.now()): WidgetSnapshot {
  const profile = getProfile();
  const { targets, data } = profile;
  const rollover = dayRollover(data);
  const today = dayOf(now, rollover);
  const meals = getAllMeals();
  const todays = meals.filter((m) => isLogged(m) && dayOf(m.createdAt, rollover) === today);
  const system = data?.measurementSystem ?? "metric";
  const { totalMl } = getDailyHydration();
  const total = formatFluidParts(totalMl, system);
  const goal = formatFluidParts(getHydrationTarget(data?.weight, data?.sex), system);
  return {
    eaten: calculateDayTotals(todays).macros,
    target: {
      calories: dayTargetOf(profile, getDayTargets(), today),
      protein: targets.protein,
      carbs: targets.carbs,
      fat: targets.fat,
    },
    water: {
      // Under a litre too, in the goal's unit: "0.75" of "2.8".
      total: total.unit === goal.unit ? total.value : String(Math.round(totalMl / 10) / 100),
      target: goal.value,
      unit: goal.unit,
    },
    usual: usualState(meals, now, rollover),
  };
}

import { addDays, format, startOfDay } from "date-fns";
import { round1 } from "@/shared/math";
import type { MacroNutrients } from "@/shared/domain";
import type { DietaryPreference, DietPlan, DietPlanMeal, PlanDayLog } from "@/shared/plans";

/** What kind of day a plan day is: an everyday one, a meat-free one, or fasting. */
export type PlanDayKind = "main" | "veg" | "fasting";

/** Which plan day: a weekday (0 = Sunday) of the plan's week, or its fasting day. */
export type PlanDayRef = number | "fasting";

type PlanDay = {
  ref: PlanDayRef;
  kind: PlanDayKind;
  meals: DietPlanMeal[];
  totalCalories: number;
  totalMacros: MacroNutrients;
  nutrition?: DietPlan["days"][number]["nutrition"];
};

/** Local calendar day, the key day logs are stored under. */
export function dayKey(date: Date): string {
  return format(date, "yyyy-MM-dd");
}

/** Whether `date` is marked as fasting and the plan has its fasting day. */
export function isFastingDate(plan: DietPlan, date: Date): boolean {
  return plan.fastingDay !== undefined && (plan.fastingDates ?? []).includes(dayKey(date));
}

/** The plan day `date` gets: the fasting day if marked, else its weekday. */
export function planDayRefFor(plan: DietPlan, date: Date): PlanDayRef {
  return isFastingDate(plan, date) ? "fasting" : date.getDay();
}

/** The meals planned for `date`: its weekday's, or the fasting day's on a fast. */
export function planDayFor(plan: DietPlan, date: Date): PlanDay {
  return planDayAt(plan, planDayRefFor(plan, date));
}

/** Index into `plan.days` for a weekday: a week by weekday, a one-day plan always its day. */
function dayIndex(plan: DietPlan, weekday: number): number {
  return plan.days.length === 7 ? weekday : 0;
}

/** One of the plan's days; a fast without a fasting day yet gets today's weekday. */
export function planDayAt(plan: DietPlan, ref: PlanDayRef): PlanDay {
  if (ref === "fasting" && plan.fastingDay) return { ref, kind: "fasting", ...plan.fastingDay };
  const weekday = ref === "fasting" ? new Date().getDay() : ref;
  const day = plan.days[dayIndex(plan, weekday)] ?? plan.days[0];
  return {
    ref: weekday,
    kind: day.veg ? "veg" : "main",
    meals: day.meals,
    totalCalories: day.totalCalories,
    totalMacros: day.totalMacros,
    ...(day.nutrition ? { nutrition: day.nutrition } : {}),
  };
}

/** A route param back to a plan day: "fasting" or a weekday; anything else is today. */
export function parsePlanDayRef(param: string | undefined): PlanDayRef {
  if (param === "fasting") return "fasting";
  const weekday = Number(param);
  return Number.isInteger(weekday) && weekday >= 0 && weekday <= 6 ? weekday : new Date().getDay();
}

/**
 * The diet a day's meals are made for: vegetarian on veg days and fasts,
 * except that a vegan or Jain plan stays so on a fast.
 */
export function dietOfDay(plan: DietPlan, kind: PlanDayKind): DietaryPreference {
  const diet = plan.dietaryPreference ?? "none";
  if (kind === "main") return diet;
  if (kind === "fasting" && (diet === "vegan" || diet === "jain")) return diet;
  return "vegetarian";
}

/** The plan with `date` marked as fasting, or unmarked. */
export function withFastingDate(plan: DietPlan, date: Date, fasting: boolean): DietPlan {
  const key = dayKey(date);
  const others = (plan.fastingDates ?? []).filter((d) => d !== key);
  return { ...plan, fastingDates: fasting ? [...others, key] : others };
}

/** Toggles 9-day Navratri fasting mode (`startDate`..`startDate + 8`) and restores everyday dates when turned off. */
export function withNavratriMode(plan: DietPlan, startDate: Date, enabled: boolean): DietPlan {
  const navratriKeys = new Set(Array.from({ length: 9 }, (_, i) => dayKey(addDays(startOfDay(startDate), i))));
  const existing = (plan.fastingDates ?? []).filter((d) => !navratriKeys.has(d));
  if (!enabled) {
    return { ...plan, fastingDates: existing, navratriActive: false };
  }
  return {
    ...plan,
    fastingDates: [...new Set([...existing, ...navratriKeys])].sort(),
    navratriActive: true,
  };
}

export type PlanMealCoverageEntry<M extends { id: string; mealType?: string } = { id: string; mealType?: string }> =
  | { status: "eaten"; source: "plan" | "logged"; meal?: M }
  | { status: "skipped" };

/**
 * Maps each planned meal key that is taken care of to its coverage entry:
 * marked eaten (linked to a non-deleted logged meal), marked skipped, or
 * covered by a meal the user logged themselves with the same meal type.
 * Each self-logged meal covers at most one planned meal, in order.
 */
export function planMealCoverage<M extends { id: string; mealType?: string; status?: string }>(
  meals: readonly DietPlanMeal[],
  log: PlanDayLog,
  logged: readonly M[],
): Map<string, PlanMealCoverageEntry<M>> {
  const covered = new Map<string, PlanMealCoverageEntry<M>>();
  const live = logged.filter((m) => m.status !== "deleted");
  const byId = new Map(live.map((m) => [m.id, m]));
  const fromPlan = new Set(Object.values(log).flatMap((s) => (s?.status === "eaten" && s.mealId ? [s.mealId] : [])));
  const own = live.filter((m) => !fromPlan.has(m.id));
  meals.forEach((meal, index) => {
    const key = planMealKey(meal, index);
    const mark = log[key];
    if (mark?.status === "skipped") {
      covered.set(key, { status: "skipped" });
      return;
    }
    if (mark?.status === "eaten") {
      if (!mark.mealId) {
        covered.set(key, { status: "eaten", source: "plan" });
        return;
      }
      const matched = byId.get(mark.mealId);
      if (matched) {
        covered.set(key, { status: "eaten", source: "plan", meal: matched });
        return;
      }
    }
    const match = own.findIndex((m) => m.mealType !== undefined && m.mealType === meal.mealType);
    if (match >= 0) {
      const [matched] = own.splice(match, 1);
      covered.set(key, { status: "eaten", source: "logged", meal: matched });
    }
  });
  return covered;
}

/**
 * Keys of the day's planned meals that are taken care of: marked eaten or
 * skipped, or covered by a meal the user logged themselves with the same meal
 * type (logged lunch some other way: the planned lunch is done). Each logged
 * meal covers one planned meal, in order.
 */
export function donePlanMeals(
  meals: readonly DietPlanMeal[],
  log: PlanDayLog,
  logged: readonly { id: string; mealType?: string; status?: string }[],
): Set<string> {
  return new Set(planMealCoverage(meals, log, logged).keys());
}

/** Index of the first planned meal not yet taken care of (see donePlanMeals); -1 once the day is done. */
export function nextPlanMealIndex(
  meals: readonly DietPlanMeal[],
  log: PlanDayLog,
  logged: readonly { id: string; mealType?: string }[],
): number {
  const done = donePlanMeals(meals, log, logged);
  return meals.findIndex((meal, i) => !done.has(planMealKey(meal, i)));
}

/** A stable key for a planned meal, for logs and list keys. */
export function planMealKey(meal: DietPlanMeal, index: number): string {
  return meal.id ?? `meal-${index}`;
}

/** The plan with one meal of one day replaced, totals recomputed. */
export function replacePlanMeal(plan: DietPlan, ref: PlanDayRef, index: number, meal: DietPlanMeal): DietPlan {
  const day = planDayAt(plan, ref);
  const meals = day.meals.map((m, i) => (i === index ? meal : m));
  const totals = sumMeals(meals);
  if (day.ref === "fasting") return { ...plan, fastingDay: { meals, ...totals } };
  const at = dayIndex(plan, day.ref);
  return { ...plan, days: plan.days.map((d, i) => (i === at ? { ...d, meals, ...totals } : d)) };
}

function sumMeals(meals: DietPlanMeal[]): { totalCalories: number; totalMacros: MacroNutrients } {
  let calories = 0;
  const macros = { protein: 0, fat: 0, carbs: 0 };
  for (const meal of meals) {
    calories += meal.totalCalories;
    for (const food of meal.foods) {
      macros.protein += food.macros.protein;
      macros.fat += food.macros.fat;
      macros.carbs += food.macros.carbs;
    }
  }
  return {
    totalCalories: Math.round(calories),
    totalMacros: { protein: round1(macros.protein), fat: round1(macros.fat), carbs: round1(macros.carbs) },
  };
}

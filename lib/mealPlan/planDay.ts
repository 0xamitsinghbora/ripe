import { addDays, format, startOfDay } from "date-fns";
import type { MacroNutrients } from "@/shared/domain";
import type { DietaryPreference, DietPlan, DietPlanMeal, PlanDayLog } from "@/shared/plans";

/** What kind of day a plan day is: an everyday one, a meat-free one, or a fast. */
export type PlanDayKind = "main" | "veg" | "vrat";

/** Which plan day: a weekday (0 = Sunday) of the plan's week, or its fast day. */
export type PlanDayRef = number | "vrat";

export type PlanDay = {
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

/** Whether `date` is marked as a fast and the plan has its vrat day. */
export function isVratDate(plan: DietPlan, date: Date): boolean {
  return plan.vratDay !== undefined && (plan.vratDates ?? []).includes(dayKey(date));
}

/** The plan day `date` gets: the fast day if marked, else its weekday. */
export function planDayRefFor(plan: DietPlan, date: Date): PlanDayRef {
  return isVratDate(plan, date) ? "vrat" : date.getDay();
}

/** The meals planned for `date`: its weekday's, or the vrat day's on a fast. */
export function planDayFor(plan: DietPlan, date: Date): PlanDay {
  return planDayAt(plan, planDayRefFor(plan, date));
}

/** Index into `plan.days` for a weekday: a week by weekday, a one-day plan always its day. */
function dayIndex(plan: DietPlan, weekday: number): number {
  return plan.days.length === 7 ? weekday : 0;
}

/** One of the plan's days; a fast without a vrat day yet gets today's weekday. */
export function planDayAt(plan: DietPlan, ref: PlanDayRef): PlanDay {
  if (ref === "vrat" && plan.vratDay) return { ref, kind: "vrat", ...plan.vratDay };
  const weekday = ref === "vrat" ? new Date().getDay() : ref;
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

/** A route param back to a plan day: "vrat" or a weekday; anything else is today. */
export function parsePlanDayRef(param: string | undefined): PlanDayRef {
  if (param === "vrat") return "vrat";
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
  if (kind === "vrat" && (diet === "vegan" || diet === "jain")) return diet;
  return "vegetarian";
}

/** The plan with `date` marked as a fast, or unmarked. */
export function withVratDate(plan: DietPlan, date: Date, fasting: boolean): DietPlan {
  const key = dayKey(date);
  const others = (plan.vratDates ?? []).filter((d) => d !== key);
  return { ...plan, vratDates: fasting ? [...others, key] : others };
}

/** Toggles 9-day Navratri Vrat mode (`startDate`..`startDate + 8`) and restores everyday dates when turned off (ISS-092). */
export function withNavratriMode(plan: DietPlan, startDate: Date, enabled: boolean): DietPlan {
  const navratriKeys = new Set(Array.from({ length: 9 }, (_, i) => dayKey(addDays(startOfDay(startDate), i))));
  const existing = (plan.vratDates ?? []).filter((d) => !navratriKeys.has(d));
  if (!enabled) {
    return { ...plan, vratDates: existing, navratriActive: false };
  }
  return {
    ...plan,
    vratDates: [...new Set([...existing, ...navratriKeys])].sort(),
    navratriActive: true,
  };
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
  logged: readonly { id: string; mealType?: string }[],
): Set<string> {
  const done = new Set<string>();
  const fromPlan = new Set(Object.values(log).flatMap((s) => (s?.status === "eaten" && s.mealId ? [s.mealId] : [])));
  const own = logged.filter((m) => !fromPlan.has(m.id));
  meals.forEach((meal, index) => {
    const key = planMealKey(meal, index);
    if (log[key]) {
      done.add(key);
      return;
    }
    const match = own.findIndex((m) => m.mealType !== undefined && m.mealType === meal.mealType);
    if (match >= 0) {
      own.splice(match, 1);
      done.add(key);
    }
  });
  return done;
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
  if (day.ref === "vrat") return { ...plan, vratDay: { meals, ...totals } };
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
  const round = (n: number) => Math.round(n * 10) / 10;
  return {
    totalCalories: Math.round(calories),
    totalMacros: { protein: round(macros.protein), fat: round(macros.fat), carbs: round(macros.carbs) },
  };
}

export type Consistency = {
  /** Planned meals eaten over planned meals, 0–100. */
  percent: number;
  eaten: number;
  skipped: number;
  planned: number;
  /** Days counted: the last seven, or fewer for a newer plan. */
  days: number;
};

/**
 * How closely the plan was followed over the last seven days, today
 * included. Days before the plan existed don't count against it, and today
 * only counts meals already marked, so the morning doesn't read as failure.
 */
export function weeklyConsistency(
  plan: DietPlan,
  getDay: (key: string) => PlanDayLog,
  now = new Date()
): Consistency {
  const today = startOfDay(now);
  const planStart = plan.createdAt ? startOfDay(new Date(plan.createdAt)) : today;
  let eaten = 0;
  let skipped = 0;
  let planned = 0;
  let days = 0;

  for (let back = 6; back >= 0; back--) {
    const date = addDays(today, -back);
    if (date < planStart) continue;
    days++;
    const log = getDay(dayKey(date));
    const statuses = Object.values(log).filter((s) => s !== undefined);
    const dayEaten = statuses.filter((s) => s.status === "eaten").length;
    eaten += dayEaten;
    skipped += statuses.length - dayEaten;
    planned += back === 0 ? statuses.length : planDayFor(plan, date).meals.length;
  }

  return {
    percent: planned > 0 ? Math.round((eaten / planned) * 100) : 0,
    eaten,
    skipped,
    planned,
    days,
  };
}

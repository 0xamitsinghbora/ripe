import type { FamilyMemberStatus, FamilyPrepMeal } from "@/shared/family";
import type { DietPlanMeal } from "@/shared/plans";

const pct = (value: number, target: number) => (target > 0 ? Math.round((value / target) * 100) : undefined);

/**
 * How the day is going, as the family head sees it: percentages of this
 * person's own targets only. No weight, body or cycle data.
 */
export function memberStatus(input: {
  day: string;
  /** Today's logged meals. */
  meals: readonly { totalMacros?: { calories: number; protein: number } }[];
  targets: { calories: number; protein: number };
  waterMl?: number;
  waterTargetMl?: number;
  workoutDone: boolean;
  streakDays: number;
}): FamilyMemberStatus {
  const calories = input.meals.reduce((s, m) => s + (m.totalMacros?.calories ?? 0), 0);
  const protein = input.meals.reduce((s, m) => s + (m.totalMacros?.protein ?? 0), 0);
  const caloriesPct = input.meals.length > 0 ? pct(calories, input.targets.calories) : undefined;
  const proteinPct = input.meals.length > 0 ? pct(protein, input.targets.protein) : undefined;
  const waterPct = input.waterMl !== undefined && input.waterTargetMl ? pct(input.waterMl, input.waterTargetMl) : undefined;
  return {
    day: input.day,
    mealsLogged: input.meals.length,
    ...(caloriesPct !== undefined ? { caloriesPct } : {}),
    ...(proteinPct !== undefined ? { proteinPct } : {}),
    ...(waterPct !== undefined ? { waterPct } : {}),
    workoutDone: input.workoutDone,
    streakDays: input.streakDays,
  };
}

const SLOT_MEAL: Record<NonNullable<DietPlanMeal["slot"]>, FamilyPrepMeal["mealType"]> = {
  sehri: "breakfast",
  iftar: "dinner",
  post_taraweeh: "snack",
};

/**
 * This person's planned food for some days, for the cook's combined list.
 * Leftovers are skipped: they were cooked the day before.
 */
export function prepMeals(days: readonly { day: string; meals: readonly DietPlanMeal[] }[]): FamilyPrepMeal[] {
  return days.flatMap(({ day, meals }) =>
    meals.flatMap((meal): FamilyPrepMeal[] => {
      const mealType = meal.mealType ?? (meal.slot ? SLOT_MEAL[meal.slot] : undefined);
      if (!mealType) return [];
      const foods = meal.foods.filter((f) => !f.leftover && f.grams > 0).map((f) => ({ name: f.name, grams: f.grams }));
      return foods.length > 0 ? [{ day, mealType, foods }] : [];
    }),
  );
}

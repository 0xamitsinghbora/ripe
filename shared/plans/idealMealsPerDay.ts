/**
 * Meal counts a plan can be made with. Two is for Ramzan (sehri and iftar)
 * and fasting days: offered, never picked as the ideal (ISS-032).
 */
export const MEALS_PER_DAY_OPTIONS = [2, 3, 4, 5] as const;
export type MealsPerDay = (typeof MEALS_PER_DAY_OPTIONS)[number];

/**
 * The meals a day that suit a calorie target, used unless the user picks
 * another number. How often you eat doesn't change fat loss, so this is about
 * portions and protein: three meals until a day's food gets too much for
 * three plates, then an evening snack (the usual Indian chai-time slot), and a
 * mid-morning one on top for big targets. Gaining adds the snack earlier, as
 * a surplus is easier to eat in four sittings and protein spreads over more meals.
 */
export function idealMealsPerDay(
  calories: number,
  goal?: "lose" | "maintain" | "gain",
  { india = false }: { india?: boolean } = {}
): MealsPerDay {
  if (calories >= 2800) return 5;
  // In India evening chai with something to eat is part of nearly every day,
  // so it is planned for, whatever the target.
  if (india || calories >= 2100 || goal === "gain") return 4;
  return 3;
}

/** The number a plan is made with: the user's pick when it is one we offer, else the ideal. */
export function resolveMealsPerDay(
  picked: number | undefined,
  calories: number,
  goal?: "lose" | "maintain" | "gain",
  options: { india?: boolean } = {}
): MealsPerDay {
  return (MEALS_PER_DAY_OPTIONS as readonly number[]).includes(picked ?? 0)
    ? (picked as MealsPerDay)
    : idealMealsPerDay(calories, goal, options);
}

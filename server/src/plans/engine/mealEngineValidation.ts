/**
 * Hard rule validation for planned days plus probiotic/prebiotic feasibility caches.
 */
import type { PlanNutrients } from "../../../../shared/plans/nutrients";
import { type FoodTemplate, isFoodAllowed } from "../../../../shared/plans/regionalDatabases";
import { daySlots, type MealType } from "./mealArchetypes";
import { round1 } from "../../../../shared/math";
import { isStaple, soyMeals } from "./mealEngineFoodFacts";
import { dayVisibleFat, effectiveFiberBand, kcalOf, nutrientRules, nutrientsOfItems, sumFoods, visibleFatLimit } from "./mealEngineNutrients";
import { dayCost, mealName, planFood } from "./mealEngineOutput";
import { maxSoyMeals, nutrientTargetsFor } from "./mealEngineRequest";
import { canUseInSlot, poolFor } from "./mealEngineScoring";
import { type DraftMeal, type MealViolation, type NormalizedMealRequest, TOLERANCE } from "./mealEngineTypes";

/** The oil limit is a range too: a little past it isn't a miss. */
export const VISIBLE_FAT_SLACK = 1 + TOLERANCE.oil;

/**
 * Checks a sized day. `rules` are hard rules (diet, portion bounds,
 * repeats, names, missing meals); `macros` are the day's numeric limits,
 * which a small food list can make impossible to meet.
 */
export function validateMeals(
  meals: DraftMeal[],
  req: NormalizedMealRequest,
  missing: MealType[] = []
): { rules: MealViolation[]; macros: MealViolation[]; nutrients: PlanNutrients } {
  const rules: MealViolation[] = missing.map((t) => `no ${t} fits the diet and cuisine`);
  const macros: MealViolation[] = [];
  const totals = sumFoods(meals.flatMap((m) => m.items.map((it) => planFood(it.food, it.grams))));
  const t = req.targets;
  const targetKcal = kcalOf(t);

  const kcalError = (totals.calories - targetKcal) / targetKcal;
  if (Math.abs(kcalError) > TOLERANCE.kcal) macros.push(`day is ${totals.calories} kcal, target ${Math.round(targetKcal)}`);
  const proteinCeiling =
    req.adaptationWeek !== undefined && req.adaptationWeek < 4 ? 1.12 : TOLERANCE.proteinCeiling;
  if (totals.protein < t.protein * TOLERANCE.proteinFloor || totals.protein > t.protein * proteinCeiling) {
    macros.push(`protein ${totals.protein} g, target ${t.protein} g`);
  }
  if (Math.abs(totals.carbs - t.carbs) > t.carbs * TOLERANCE.carbs) macros.push(`carbs ${totals.carbs} g, target ${t.carbs} g`);
  const fatTol = req.lifestyleConditions?.length && req.diet !== "vegan" ? 0.08 : TOLERANCE.fat;
  if (Math.abs(totals.fat - t.fat) > t.fat * fatTol) macros.push(`fat ${totals.fat} g, target ${t.fat} g`);
  // Oil and ghee too: a limit the portions keep under, missed only when nothing else fits.
  const fatMax = visibleFatLimit(req);
  const oil = dayVisibleFat(meals);
  if (oil > fatMax * VISIBLE_FAT_SLACK) macros.push(`oil and ghee ${round1(oil)} g, at most ${round1(fatMax)} g`);
  // The budget is a range like the macros: a little over isn't a miss.
  if (req.dailyBudget !== undefined) {
    const cost = dayCost(meals, req);
    if (cost > req.dailyBudget * (1 + TOLERANCE.budget)) macros.push(`day costs ${round1(cost)}, budget ${round1(req.dailyBudget)}`);
  }

  // Gut health is a hard rule, not a nicety: fibre in its band, and a food
  // with live cultures every day the diet and cuisine have one.
  const items = meals.flatMap((m) => m.items);
  const fiber = items.reduce((sum, it) => sum + (it.food.profile.fiber * it.grams) / 100, 0);
  const band = effectiveFiberBand(req, targetKcal);
  if (!req.fasting && fiber < band.min) rules.push(`fibre ${round1(fiber)} g, at least ${round1(band.min)} g`);
  if (fiber > band.max) rules.push(`fibre ${round1(fiber)} g, at most ${round1(band.max)} g`);
  if (probioticPossible(req) && !items.some((it) => it.food.profile.gut.includes("probiotic"))) {
    rules.push("no probiotic food");
  }
  if (prebioticPossible(req) && !items.some((it) => it.food.profile.gut.includes("prebiotic"))) {
    rules.push("no prebiotic food");
  }
  const nutrients = nutrientsOfItems(items);
  rules.push(...nutrientRules(nutrients, req, nutrientTargetsFor(req)));
  const soy = soyMeals(meals.map((m) => m.items.map((it) => it.food)));
  if (soy > maxSoyMeals(req)) rules.push(`soy at ${String(soy)} meals, at most ${String(maxSoyMeals(req))}`);

  // Every main meal tastes and eats of more than one thing.
  for (const meal of meals) {
    if (meal.mealType === "snack" || meal.items.length < 2) continue;
    if (new Set(meal.items.flatMap((it) => it.food.profile.flavors)).size < 2) rules.push(`${meal.mealType} has under 2 tastes`);
    if (new Set(meal.items.flatMap((it) => it.food.profile.textures)).size < 2) rules.push(`${meal.mealType} has under 2 textures`);
  }

  // A food may repeat only when the role had nothing else left: every
  // alternative is already on today's plan.
  const onPlan = new Set(meals.flatMap((m) => m.items.map((it) => it.food)));
  const seen = new Set<FoodTemplate>();
  for (const meal of meals) {
    for (const it of meal.items) {
      if (!isFoodAllowed(it.food, req.diet, req.allergies)) rules.push(`${it.food.name} breaks the diet or allergies`);
      if (it.grams < it.bounds[0] || it.grams > it.bounds[1]) {
        rules.push(`${it.food.name} is ${it.grams} g (${it.bounds[0]}-${it.bounds[1]})`);
      }
      if (seen.has(it.food) && !isStaple(it.food) && it.alternatives.some((alt) => !onPlan.has(alt))) {
        rules.push(`${it.food.name} repeats`);
      }
      seen.add(it.food);
    }
    if (mealName(meal).includes("{")) rules.push(`${meal.mealType} name names a food it doesn't have`);
  }
  return { rules, macros, nutrients };
}

export const probioticCache = new Map<string, boolean>();
export const prebioticCache = new Map<string, boolean>();

export function cooksCacheKey(req: NormalizedMealRequest): string {
  if (!req.cooks) return "";
  return Object.entries(req.cooks)
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([k, v]) => `${k}=${v}`)
    .join(",");
}

/** Whether the day can have a food with prebiotic fibre (legumes, oats, onions) in any of its meals. */
export function prebioticPossible(req: NormalizedMealRequest): boolean {
  if (req.fasting) return false;
  const key = `${req.cuisine}|${req.diet}|${req.allergies.join(",")}|${req.mealsPerDay}${req.skipBreakfast ? "-nobf" : ""}|${req.kitchen?.join(",") ?? ""}|${cooksCacheKey(req)}|${req.diningOut ? "diningOut" : ""}`;
  let possible = prebioticCache.get(key);
  if (possible === undefined) {
    const mealTypes = daySlots(req.cuisine, req.mealsPerDay, req.ramzanMode, req.skipBreakfast).map((s) => s.mealType);
    possible = poolFor(req).some(
      (f) =>
        f.profile.gut.includes("prebiotic") &&
        mealTypes.some((m) => f.meals.includes(m) && canUseInSlot(f, req, m)),
    );
    prebioticCache.set(key, possible);
  }
  return possible;
}

/**
 * Whether the day can have a probiotic food: the diet, allergies and cuisine
 * allow one that a meal of the day can hold (a fermented side or a dairy
 * main). Jain with a dairy allergy, for one, has none.
 */
export function probioticPossible(req: NormalizedMealRequest): boolean {
  const key = `${req.cuisine}|${req.diet}|${req.allergies.join(",")}|${req.mealsPerDay}${req.skipBreakfast ? "-nobf" : ""}|${req.fasting ? "fasting" : ""}|${req.kitchen?.join(",") ?? ""}|${cooksCacheKey(req)}|${req.diningOut ? "diningOut" : ""}`;
  let possible = probioticCache.get(key);
  if (possible === undefined) {
    const mealTypes = daySlots(req.cuisine, req.mealsPerDay, req.ramzanMode, req.skipBreakfast).map((s) => s.mealType);
    possible = poolFor(req).some(
      (f) =>
        f.profile.gut.includes("probiotic") &&
        (f.category === "veg" || f.category === "dairy") &&
        mealTypes.some((m) => f.meals.includes(m) && canUseInSlot(f, req, m)),
    );
    probioticCache.set(key, possible);
  }
  return possible;
}

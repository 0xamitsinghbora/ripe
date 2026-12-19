import { normalizeName } from "../math";
import type { DietPlanMeal, DietPlanMealFood } from "../plans";
import {
  findPlanFoodTemplate,
  getFoodDatabaseForCulinary,
  isFoodAllowed,
  type DietaryPreference,
  type FoodTemplate,
  type MealTime,
} from "./regionalDatabases";
import type { MacroNutrients } from "../domain";

export type FoodSwapOption = {
  /** Ready to put in the meal in place of the old food, at about the same calories. */
  food: DietPlanMealFood;
  /** Short name for the button: "Swap for Brown Rice". */
  label: string;
  /** What changes, when worth saying: "+6 g protein", "More fibre", "Cheaper". */
  why?: string;
};

type FoodSwapInput = {
  food: DietPlanMealFood;
  mealTime: MealTime;
  diet: DietaryPreference;
  allergies: string[];
  /** Dislikes: a food whose name contains one of these words is left out. */
  avoid?: readonly string[];
  /** The meal's other foods, so a swap doesn't double one up. */
  mealFoods?: readonly string[];
  count?: number;
};

const kcalPer100 = (m: MacroNutrients) => m.protein * 4 + m.carbs * 4 + m.fat * 9;
/** Portions further than this from the old food's calories aren't offered. */
const CALORIE_SLACK = 0.15;
/** A bigger serving than this isn't offered, unless the old food was about as big: 585 g of dahi is no stand-in for paneer. */
const MAX_SERVING_GRAMS = 400;

function avoided(food: FoodTemplate, terms: readonly string[]): boolean {
  const text = ` ${normalizeName(`${food.name} ${food.label}`)} `;
  return terms.some((term) => {
    const t = normalizeName(term);
    return t.length > 0 && text.includes(` ${t}`);
  });
}

/**
 * Other foods that can stand in for one food in a planned meal: same kind
 * (a grain for a grain), right for the meal and the user's diet and
 * allergies, sized to about the same calories. Deterministic: everyday foods
 * and those closest in protein come first, then by name.
 */
export function suggestFoodSwaps(input: FoodSwapInput): FoodSwapOption[] {
  const original = findPlanFoodTemplate(input.food.name);
  if (!original) return [];
  const targetKcal = input.food.calories ?? (input.food.grams * kcalPer100(original.macrosPer100g)) / 100;
  if (targetKcal <= 0) return [];

  const taken = new Set([original.name, ...(input.mealFoods ?? [])].map((n) => normalizeName(n)));
  const oldProtein = input.food.macros.protein;
  const oldFiber = input.food.fiber ?? (original.profile.fiber * input.food.grams) / 100;
  const oldCost = (original.costPer100g * input.food.grams) / 100;

  const options: (FoodSwapOption & { score: number })[] = [];
  for (const alt of getFoodDatabaseForCulinary().database) {
    if (alt.category !== original.category || !alt.meals.includes(input.mealTime)) continue;
    if (alt.fastingOnly || alt.noStoveOnly) continue;
    if (original.taste && alt.taste && alt.taste !== original.taste) continue;
    if (taken.has(normalizeName(alt.name)) || taken.has(normalizeName(alt.label))) continue;
    if (!isFoodAllowed(alt, input.diet, input.allergies) || avoided(alt, input.avoid ?? [])) continue;

    const per100 = kcalPer100(alt.macrosPer100g);
    if (per100 <= 0) continue;
    let grams = Math.round((targetKcal / per100) * 100 / 5) * 5;
    if (alt.maxGrams) grams = Math.min(grams, alt.maxGrams);
    if (grams < 5 || grams > Math.max(MAX_SERVING_GRAMS, input.food.grams * 1.5)) continue;
    const calories = Math.round((per100 * grams) / 100);
    if (Math.abs(calories - targetKcal) > targetKcal * CALORIE_SLACK) continue;

    const scale = grams / 100;
    const macros = {
      protein: Math.round(alt.macrosPer100g.protein * scale * 10) / 10,
      carbs: Math.round(alt.macrosPer100g.carbs * scale * 10) / 10,
      fat: Math.round(alt.macrosPer100g.fat * scale * 10) / 10,
    };
    const fiber = Math.round(alt.profile.fiber * scale * 10) / 10;

    const why: string[] = [];
    const proteinGain = Math.round(macros.protein - oldProtein);
    if (proteinGain >= 3) why.push(`+${proteinGain} g protein`);
    if (fiber - oldFiber >= 1.5) why.push("More fibre");
    if (alt.costPer100g * scale <= oldCost * 0.85) why.push("Cheaper");

    const everyday = alt.regions?.length === 0 ? 0 : 1;
    const score = everyday * 10 - Math.abs(macros.protein - oldProtein) / 5;
    options.push({
      food: { name: alt.name, grams, macros, calories, fiber },
      label: alt.label,
      ...(why.length > 0 ? { why: why.slice(0, 2).join(" · ") } : {}),
      score,
    });
  }

  return options
    .sort((a, b) => b.score - a.score || a.food.name.localeCompare(b.food.name))
    .slice(0, input.count ?? 3)
    .map(({ score: _score, ...option }) => option);
}

const kcalOfFood = (f: DietPlanMealFood) => f.calories ?? Math.round(kcalPer100(f.macros));
const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * The meal with one food swapped, totals recomputed. The meal's name follows
 * when it names the old food ("Dal & Roti" → "Dal & Jowar Roti"). Save it with
 * `replacePlanMeal`.
 */
export function withSwappedFood(meal: DietPlanMeal, foodIndex: number, option: FoodSwapOption): DietPlanMeal {
  const old = meal.foods.at(foodIndex);
  if (!old) return meal;
  const foods = meal.foods.map((f, i) => (i === foodIndex ? option.food : f));
  const oldLabel = findPlanFoodTemplate(old.name)?.label;
  const name = oldLabel && meal.name.includes(oldLabel) ? meal.name.replace(oldLabel, option.label) : meal.name;
  const fiber = foods.every((f) => f.fiber !== undefined) ? round1(foods.reduce((s, f) => s + (f.fiber ?? 0), 0)) : undefined;
  return {
    ...meal,
    name,
    foods,
    totalCalories: Math.round(foods.reduce((s, f) => s + kcalOfFood(f), 0)),
    totalMacros: {
      protein: round1(foods.reduce((s, f) => s + f.macros.protein, 0)),
      carbs: round1(foods.reduce((s, f) => s + f.macros.carbs, 0)),
      fat: round1(foods.reduce((s, f) => s + f.macros.fat, 0)),
    },
    ...(fiber !== undefined ? { fiber } : {}),
  };
}

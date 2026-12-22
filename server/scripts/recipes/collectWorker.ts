import { randomUUID } from "node:crypto";
import { parentPort, workerData } from "node:worker_threads";
import type { MealPlanRequest } from "../../../shared/api";
import type { CulinaryPreference, DietaryPreference, DietPlanMeal } from "../../../shared/plans";
import { generateRulesMealPlan, suggestRulesMealSwaps } from "../../src/plans/engine/mealEngine";
import {
  baseRecipeKey,
  DEFAULT_RECIPE_KITCHEN,
  recipeDiet,
  recipeFoods,
  type RecipeDiet,
  type RecipeFood,
} from "../../src/plans/recipes/recipeKey";

export type CollectJob = {
  cuisine: CulinaryPreference;
  diet: DietaryPreference;
  goal: "lose" | "maintain" | "gain";
  mealsPerDay: number;
  monthlyBudget: string;
  targetCalories: number;
  variant: number;
};

export type CollectedMeal = {
  key: string;
  name: string;
  mealType?: DietPlanMeal["mealType"];
  foods: RecipeFood[];
  diet: RecipeDiet;
  seen: number;
};

const jobs = workerData as CollectJob[];
const meals = new Map<string, CollectedMeal>();
const deps = { newId: randomUUID, now: Date.now };

function add(meal: DietPlanMeal, diet: DietaryPreference) {
  const foods = recipeFoods(meal.foods);
  if (foods.length === 0) return;
  const recipeDietGroup = recipeDiet(diet);
  const key = baseRecipeKey(recipeDietGroup, DEFAULT_RECIPE_KITCHEN, foods);
  const known = meals.get(key);
  if (known) known.seen++;
  else meals.set(key, { key, name: meal.name, mealType: meal.mealType, foods, diet: recipeDietGroup, seen: 1 });
}

for (const job of jobs) {
  const request: MealPlanRequest = {
    locale:
      job.cuisine === "indian"
        ? { countryCode: "IN", currencySymbol: "₹", isIndianRegion: true }
        : { countryCode: "US", currencySymbol: "$", isIndianRegion: false },
    dietaryPreference: job.diet,
    culinaryPreference: job.cuisine,
    allergies: [],
    monthlyBudget: job.monthlyBudget,
    mealsPerDay: job.mealsPerDay,
    targetCalories: job.targetCalories,
    profile: { goal: job.goal } as MealPlanRequest["profile"],
    variant: job.variant,
  };
  const days: [MealPlanRequest, DietaryPreference][] = [[request, job.diet]];
  if (job.diet === "none" || job.diet === "eggetarian") {
    days.push([{ ...request, dietaryPreference: "vegetarian", mainDiet: job.diet }, "vegetarian"]);
  }
  for (const [dayRequest, dayDiet] of days) {
    const { plan } = generateRulesMealPlan(dayRequest, deps);
    for (const [weekday, day] of plan.days.entries()) {
      for (const [slotIndex, meal] of day.meals.entries()) {
        add(meal, dayDiet);
        if (job.variant > 0 || weekday !== 1) continue;
        const { targetCalories: _t, variant: _v, mainDiet: _m, days: _d, ...base } = dayRequest;
        for (const swap of suggestRulesMealSwaps(
          { ...base, meal, slotIndex, mealsPerDay: job.mealsPerDay, weekday },
          deps,
        )) {
          add(swap, dayDiet);
        }
      }
    }
  }
}

parentPort?.postMessage([...meals.values()]);

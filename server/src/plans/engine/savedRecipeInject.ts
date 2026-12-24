/**
 * Deterministic injection of user-saved recipes into a generated meal plan.
 * Strictly honors dietary rules, allergies, avoid terms, calorie fit, and
 * `MAX_WEEK_REPEATS`. Zero AI cost; never touches existing plans when empty.
 */

import type { MealPlanRequest, SavedRecipeCandidate } from "../../../../shared/api";
import type { DietPlan, DietPlanMeal } from "../../../../shared/plans";
import { round1 } from "../../../../shared/math";

const MAX_WEEK_REPEATS = 2;
const CALORIE_FIT_RATIO = 0.28; // within ±28% of the replaced slot's calories

function isRecipeAllowed(recipe: SavedRecipeCandidate, request: MealPlanRequest): boolean {
  const allergies = request.allergies.map((a) => a.toLowerCase().trim()).filter((a) => a && a !== "none");
  const avoids = (request.avoidFoods ?? []).map((a) => a.toLowerCase().trim()).filter(Boolean);
  const nameLower = recipe.name.toLowerCase();
  const foodText = recipe.foods.map((f) => f.name.toLowerCase()).join(" ");
  const hay = `${nameLower} ${foodText}`;

  // Allergen hard filter
  if (allergies.length > 0) {
    const tagged = (recipe.allergens ?? []).map((a) => a.toLowerCase().trim());
    if (allergies.some((a) => tagged.includes(a) || hay.includes(a))) return false;
  }

  // Avoid term hard filter
  if (avoids.some((a) => hay.includes(a))) return false;

  // Diet hard filter when tags are known
  const tags = new Set((recipe.dietTags ?? []).map((t) => t.toLowerCase()));
  if (request.dietaryPreference === "vegan" && tags.size > 0 && !tags.has("vegan")) return false;
  if (request.dietaryPreference === "vegetarian" && tags.size > 0 && !tags.has("vegetarian") && !tags.has("vegan")) {
    return false;
  }
  if (request.dietaryPreference === "jain" && tags.size > 0 && !tags.has("jain")) return false;
  if (request.dietaryPreference === "jain" && /\b(onion|garlic|potato|carrot|radish|meat|chicken|fish|egg)\b/i.test(hay)) {
    return false;
  }

  if (!(recipe.calories >= 50 && recipe.foods.length > 0)) return false;
  return true;
}

function toDietPlanMeal(recipe: SavedRecipeCandidate, mealType: DietPlanMeal["mealType"]): DietPlanMeal {
  return {
    id: `recipe:${recipe.id}`,
    name: recipe.name,
    mealType,
    foods: recipe.foods.map((f) => ({
      name: f.name,
      grams: Math.round(f.grams),
      calories: Math.round(f.calories),
      macros: {
        protein: round1(f.protein),
        carbs: round1(f.carbs),
        fat: round1(f.fat),
      },
    })),
    totalCalories: Math.round(recipe.calories),
    totalMacros: {
      protein: round1(recipe.protein),
      carbs: round1(recipe.carbs),
      fat: round1(recipe.fat),
    },
  };
}

/**
 * Replaces matching slots inside `plan` with qualifying saved recipes (up to
 * `MAX_WEEK_REPEATS` per recipe across a week) when calories are close enough.
 */
export function injectSavedRecipesIntoPlan(plan: DietPlan, request: MealPlanRequest): DietPlan {
  const raw = request.savedRecipes;
  if (!raw || raw.length === 0) return plan;

  const eligible = raw.slice(0, 30).filter((r) => isRecipeAllowed(r, request));
  if (eligible.length === 0) return plan;

  const uses = new Map<string, number>();

  const pickForSlot = (meal: DietPlanMeal): SavedRecipeCandidate | null => {
    const slotType = meal.mealType;
    if (!slotType || meal.totalCalories <= 0) return null;
    const candidates = eligible.filter((r) => {
      if ((uses.get(r.id) ?? 0) >= MAX_WEEK_REPEATS) return false;
      if (!r.mealTypes.includes(slotType)) return false;
      const diff = Math.abs(r.calories - meal.totalCalories) / meal.totalCalories;
      return diff <= CALORIE_FIT_RATIO;
    });
    if (candidates.length === 0) return null;
    // Prefer least-used, closest-calorie match
    candidates.sort((a, b) => {
      const ua = uses.get(a.id) ?? 0;
      const ub = uses.get(b.id) ?? 0;
      if (ua !== ub) return ua - ub;
      return Math.abs(a.calories - meal.totalCalories) - Math.abs(b.calories - meal.totalCalories);
    });
    return candidates[0];
  };

  const days = plan.days.map((day) => {
    let swappedToday = false;
    const meals = day.meals.map((meal) => {
      if (swappedToday) return meal;
      const pick = pickForSlot(meal);
      if (!pick) return meal;
      swappedToday = true;
      uses.set(pick.id, (uses.get(pick.id) ?? 0) + 1);
      return toDietPlanMeal(pick, meal.mealType);
    });
    const totalCalories = meals.reduce((s, m) => s + m.totalCalories, 0);
    const totalMacros = meals.reduce(
      (acc, m) => ({
        protein: round1(acc.protein + (m.totalMacros?.protein ?? 0)),
        carbs: round1(acc.carbs + (m.totalMacros?.carbs ?? 0)),
        fat: round1(acc.fat + (m.totalMacros?.fat ?? 0)),
      }),
      { protein: 0, carbs: 0, fat: 0 },
    );
    return { ...day, meals, totalCalories, totalMacros };
  });
  return { ...plan, days };
}

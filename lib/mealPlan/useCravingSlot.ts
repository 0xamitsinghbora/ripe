import { dayOf } from "@/lib/progress/streaks";
import { useMealPlan, useProfile } from "@/lib/db/hooks";
import {
  addDayAdjustments,
  getDayTargets,
  removeDayAdjustments,
} from "@/lib/db/repositories/dayTargetRepository";
import { getActiveMealPlan, saveActiveMealPlan } from "@/lib/db/repositories/mealPlanRepository";
import { dayRollover } from "@/shared/domain";
import { dayFloor } from "@/shared/nutrition/computeCalorieTarget";
import { catalogPlanMeal, type CatalogRecipe } from "./catalogMeal";
import { mealRecipeRequest, rememberMealRecipe } from "./mealRecipes";
import { dietOfDay, parsePlanDayRef, planDayAt, replacePlanMeal } from "./planDay";
import { realThingOffer } from "./realThing";

/** The planned meal a craving would replace, when the screen was opened from one. */
export default function useCravingSlot(params: { day?: string; index?: string }) {
  const plan = useMealPlan();
  const { data, targets } = useProfile();
  const ref = params.day === undefined ? null : parsePlanDayRef(params.day);
  const index = Number(params.index ?? Number.NaN);
  const planDay = plan && ref !== null ? planDayAt(plan, ref) : undefined;
  const meal = planDay?.meals.at(index);
  const diet = plan && planDay ? dietOfDay(plan, planDay.kind) : undefined;

  /** Puts the recipe in the slot. Returns its Undo, or null when it can't go in. */
  const swapIn = (recipe: CatalogRecipe): (() => void) | null => {
    if (!plan || ref === null || !meal || !diet) return null;
    const next = catalogPlanMeal(recipe, meal.mealType);
    if (!next) return null;
    rememberMealRecipe(mealRecipeRequest(next, diet, plan.allergies, data?.kitchenAppliances), recipe);
    saveActiveMealPlan(replacePlanMeal(plan, ref, index, next));
    return () => {
      // On the plan as it is now, so other changes made since stay.
      const now = getActiveMealPlan();
      if (now) saveActiveMealPlan(replacePlanMeal(now, ref, index, meal));
    };
  };

  const today = dayOf(Date.now(), dayRollover(data));
  /**
   * What having the usual version costs the next days, over the planned meal
   * (or, with none, over the recipe). Null when the recipe doesn't say what that is.
   */
  const realThing = (recipe: CatalogRecipe, recipeCalories: number) => {
    if (!recipe.usual) return null;
    const { adjustments, pause } = getDayTargets();
    return realThingOffer({
      id: `craving:${recipe.id}:${today}`,
      usualCalories: recipe.usual.calories,
      plannedCalories: meal?.totalCalories ?? recipeCalories,
      day: today,
      base: targets.calories,
      floor: dayFloor(data, targets.calories),
      existing: adjustments,
      pause,
      weekendBanking: data?.weekendBanking === true,
    });
  };

  /** Saves the trims of a real-thing offer. Returns its Undo. */
  const makeRoom = (offer: NonNullable<ReturnType<typeof realThing>>): (() => void) | undefined => {
    if (offer.trims.length === 0) return undefined;
    const { id } = offer.trims[0];
    // Asking twice on one day must not trim twice.
    removeDayAdjustments(id);
    addDayAdjustments(offer.trims, today);
    return () => {
      removeDayAdjustments(id);
    };
  };

  return { meal, diet, swapIn, realThing, makeRoom };
}

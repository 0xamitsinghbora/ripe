import type { MealPlanRequest } from "@/shared/api";
import type { DietaryPreference, DietPlan } from "@/shared/plans";
import * as api from "../api/client";
import { getUserLocaleInfo } from "../units/localization";

export type MealPlanOptions = Omit<MealPlanRequest, "locale">;

/** Diets with meat, fish or eggs in them, which can take days off. */
const MEAT_DIETS: DietaryPreference[] = ["none", "halal", "kosher", "pescatarian", "eggetarian"];

/** Whether the diet includes meat, fish or eggs, so it can take days off. */
export function dietIncludesMeat(diet: DietaryPreference | undefined): boolean {
  return MEAT_DIETS.includes(diet ?? "none");
}

/** True when the diet eats meat, fish or eggs on some days but not all. */
export function hasVegDays(diet: DietaryPreference | undefined, meatDays: number[] | undefined): boolean {
  return dietIncludesMeat(diet) && meatDays !== undefined && meatDays.length < 7;
}

/**
 * Generates a meal plan on the server (model first, rules engine as its
 * fallback), priced in the user's currency. Throws `ApiRequestError` when the
 * server can't be reached.
 *
 * When the profile keeps some days meat-free, a vegetarian day is made
 * alongside and served on those days. If only that one fails, the plan comes
 * back without it rather than not at all.
 */
export async function generatePersonalizedMealPlan(options: MealPlanOptions): Promise<DietPlan> {
  const locale = getUserLocaleInfo(options.profile?.country);
  const request: MealPlanRequest = {
    ...options,
    locale: {
      countryCode: locale.countryCode,
      currencySymbol: locale.currencySymbol,
      isIndianRegion: locale.isIndianRegion,
    },
  };

  const meatDays = options.profile?.meatDays;
  if (!hasVegDays(options.dietaryPreference, meatDays)) {
    return api.generateMealPlan(request);
  }

  const [main, veg] = await Promise.allSettled([
    api.generateMealPlan(request),
    // mainDiet lets the server keep the vegetarian day's foods apart from the main day's.
    api.generateMealPlan({ ...request, dietaryPreference: "vegetarian", mainDiet: options.dietaryPreference }),
  ]);
  if (main.status === "rejected") throw main.reason;
  if (veg.status === "rejected") return main.value;
  return {
    ...main.value,
    meatDays,
    vegDay: {
      meals: veg.value.meals,
      totalCalories: veg.value.totalCalories,
      totalMacros: veg.value.totalMacros,
    },
  };
}

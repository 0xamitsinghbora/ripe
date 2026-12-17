import type { MealPlanRequest } from "@/shared/api";
import { type ProfileData, dayRollover } from "@/shared/domain";
import type { CulinaryPreference, DietaryPreference, DietPlan, PlanDayMeals } from "@/shared/plans";
import { applyTravelMealOptions } from "../travel/travelMode";
import { profileForTravel } from "@/shared/plans/travel";
import { mealPlanFor } from "./planSource";
import { getUserLocaleInfo } from "../units/localization";
import { currentBanditContext, currentFoodPreferences } from "../food/personal";
import { seasonalDropFoodNames } from "@/shared/planning/seasonalDrops";
import { getAllMeals, getLoggedFoodCounts } from "../db/repositories/mealRepository";
import { getLoggedPlanMealIds } from "../db/repositories/planLogRepository";
import { adaptationState } from "@/shared/plans/adaptation";
import { recentIntakeAverages } from "../nutrition/adaptation";
import macrosToKcal from "@/shared/nutrition/macrosToKcal";

export type MealPlanOptions = Omit<MealPlanRequest, "locale">;

function requestLocale(): MealPlanRequest["locale"] {
  const { countryCode, currencySymbol, isIndianRegion } = getUserLocaleInfo();
  return { countryCode, currencySymbol, isIndianRegion };
}

/** Diets with meat, fish or eggs in them, which can take days off. */
const MEAT_DIETS: DietaryPreference[] = ["none", "eggetarian"];

/** Whether the diet includes meat, fish or eggs, so it can take days off. */
export function dietIncludesMeat(diet: DietaryPreference | undefined): boolean {
  return MEAT_DIETS.includes(diet ?? "none");
}

/**
 * Generates a week's meal plan with the rules engine (no model), priced in
 * the user's currency: on the server, or on the phone when the server can't
 * be reached. Throws `ApiRequestError` only when the server refuses the
 * request. Days the profile keeps meat-free come back vegetarian, inside the
 * same week.
 */
export async function generatePersonalizedMealPlan(options: MealPlanOptions): Promise<DietPlan> {
  const effective = applyTravelMealOptions(options, options.profile?.travel);
  const foodPreferences =
    effective.foodPreferences ?? currentFoodPreferences(getLoggedFoodCounts(getLoggedPlanMealIds()));
  const month = effective.month ?? new Date().getMonth() + 1;
  const bandit = effective.bandit ?? currentBanditContext(seasonalDropFoodNames(month));
  const startAt = effective.profile?.adaptationStartedAt ?? effective.profile?.phaseStartedAt;
  const adaptationWeek =
    effective.adaptationWeek ??
    (startAt !== undefined
      ? (() => {
          const state = adaptationState(startAt);
          if (!state.isRamping) return 4;
          const recent = recentIntakeAverages(getAllMeals(), Date.now(), dayRollover(effective.profile));
          // If the user already eats >= 14 g/1000 kcal fibre habitually, skip the fibre ramp.
          if (recent.fiberPer1000Kcal !== undefined && recent.fiberPer1000Kcal >= 14) return 4;
          return state.week;
        })()
      : undefined);
  return mealPlanFor({
    ...effective,
    month,
    ...(adaptationWeek !== undefined ? { adaptationWeek } : {}),
    ...(foodPreferences ? { foodPreferences } : {}),
    ...(bandit ? { bandit } : {}),
    locale: requestLocale(),
  });
}

/** The request for a plan's fasting day: the plan's own diet, budget, meal count and targets, with fasting foods only. */
function fastingDayRequest(plan: DietPlan, profile: ProfileData | undefined): MealPlanOptions {
  const macros = plan.targetMacros;
  return {
    dietaryPreference: plan.dietaryPreference ?? "vegetarian",
    culinaryPreference: plan.culinaryPreference as CulinaryPreference | undefined,
    allergies: (plan.allergies ?? []).filter((a) => a !== "none"),
    monthlyBudget: plan.monthlyBudget ?? "moderate",
    mealsPerDay: plan.days[0]?.meals.length,
    ...(macros
      ? {
          targetMacros: macros,
          targetCalories: Math.round(macrosToKcal(macros)),
        }
      : {}),
    avoidFoods: profile?.dislikedFoods?.length ? profile.dislikedFoods : undefined,
    profile: profile?.travel?.active ? profileForTravel(profile, profile.travel) : profile,
    fast: "fasting",
    days: 1,
  };
}

/**
 * Makes the plan's fasting day, the first time a day is marked as a fast,
 * on the server or, offline, on the phone.
 */
export async function generateFastingDay(plan: DietPlan, profile: ProfileData | undefined): Promise<PlanDayMeals> {
  const options = fastingDayRequest(plan, profile);
  const day = await mealPlanFor({
    ...options,
    locale: requestLocale(),
  });
  const [fasting] = day.days;
  return { meals: fasting.meals, totalCalories: fasting.totalCalories, totalMacros: fasting.totalMacros };
}

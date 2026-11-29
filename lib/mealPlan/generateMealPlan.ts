import type { MealPlanRequest } from "@/shared/api";
import type { DietPlan } from "@/shared/plans";
import * as api from "../api/client";
import { getUserLocaleInfo } from "../units/localization";

export type MealPlanOptions = Omit<MealPlanRequest, "locale">;

/**
 * Generates a meal plan on the server (model first, template engine as its
 * fallback), priced in the user's currency. Throws `ApiRequestError` when the
 * server can't be reached.
 */
export function generatePersonalizedMealPlan(options: MealPlanOptions): Promise<DietPlan> {
  const locale = getUserLocaleInfo(options.profile?.country);
  return api.generateMealPlan({
    ...options,
    locale: {
      countryCode: locale.countryCode,
      currencySymbol: locale.currencySymbol,
      isIndianRegion: locale.isIndianRegion,
    },
  });
}

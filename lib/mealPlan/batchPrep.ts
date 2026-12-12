import type { BatchPrepMealInput, BatchPrepRequest, SubscriptionStatus } from "@/shared/api";
import type { DietPlan, DietPlanMeal } from "@/shared/plans";

const MAX_BATCH_MEALS = 4;

const NO_COOK_FOOD_RE = /\b(?:milk|curd|dahi|chaas|buttermilk|lassi|whey|banana|apple|orange|almonds?|walnuts?|peanuts?|dates?)\b/i;

function isCookedMeal(meal: DietPlanMeal): boolean {
  if (meal.cook === "mess" || meal.cook === "tiffin") return false;
  const cookedFoods = meal.foods.filter((f) => !f.leftover && !NO_COOK_FOOD_RE.test(f.name));
  return cookedFoods.length > 0;
}

/**
 * Extracts up to 4 representative home-cooked meals repeated during the week for
 * once-weekly Sunday parallel batch-prep synthesis (ISS-085).
 */
export function extractWeeklyCookedMeals(plan: DietPlan): BatchPrepMealInput[] {
  const bySignature = new Map<
    string,
    { mealType: DietPlanMeal["mealType"]; name: string; days: number; foods: { name: string; grams: number }[] }
  >();

  for (const day of plan.days) {
    for (const meal of day.meals) {
      if (!isCookedMeal(meal)) continue;
      const cookedFoods = meal.foods
        .filter((f) => !f.leftover)
        .map((f) => ({ name: f.name.trim(), grams: Math.round(f.grams) }))
        .filter((f) => f.name.length > 0 && f.grams > 0);
      if (cookedFoods.length === 0) continue;

      const sig = `${meal.name.trim().toLowerCase()}|${cookedFoods
        .map((f) => f.name.toLowerCase())
        .sort()
        .join(",")}`;
      const existing = bySignature.get(sig);
      if (existing) {
        existing.days = Math.min(7, existing.days + 1);
      } else {
        bySignature.set(sig, {
          name: meal.name.trim(),
          mealType: meal.mealType,
          days: 1,
          foods: cookedFoods,
        });
      }
    }
  }

  return [...bySignature.values()]
    .sort((a, b) => b.days - a.days || b.foods.length - a.foods.length)
    .slice(0, MAX_BATCH_MEALS);
}

/** Deterministic local cache key for one week + language + kitchen setup. */
export function batchPrepClientKey(request: BatchPrepRequest): string {
  const meals = request.meals
    .map((m) => `${m.name.toLowerCase()}#${m.days}`)
    .sort()
    .join("|");
  return `${request.language}~${request.dietaryPreference}~${[...(request.appliances ?? [])].sort().join(",")}~${meals}`;
}

/**
 * Only paid / trial / freeForAll sessions can invoke the optional LLM Sunday
 * batch-prep synthesizer (Zero-COGS accounts stay 100% deterministic/offline).
 */
export function canUseAiBatchPrep(subscription: SubscriptionStatus | null): boolean {
  return (subscription?.isPro ?? false) || (subscription?.freeForAll ?? false);
}

import { randomUUID } from "node:crypto";
import type { MealPlanRequest, MealSwapRequest, PlanLocale } from "../../../shared/api";
import type { MacroNutrients } from "../../../shared/domain";
import type { DietPlan, DietPlanMeal, DietPlanMealFood, FoodAisle } from "../../../shared/plans";
import type { Ai } from "../ai/model";
import { mealPlanPrompt } from "../ai/prompts";
import type { EngineDeps } from "./engine/deps";
import { defaultMacros, formatCurrency, generateRulesMealPlan, suggestRulesMealSwaps } from "./engine/mealEngine";

const productionDeps: EngineDeps = { newId: randomUUID, now: Date.now };

/**
 * Generates a meal plan: the model first, the rules engine
 * (engine/mealEngine.ts) when the model is down, out of allowance, or replies
 * with something unusable. Either way the caller gets a plan.
 */
export async function generateMealPlan(
  ai: Ai,
  options: MealPlanRequest,
  deps: EngineDeps = productionDeps
): Promise<DietPlan> {
  const {
    dietaryPreference = "none",
    culinaryPreference,
    allergies = [],
    monthlyBudget = "moderate",
    mealsPerDay = 3,
    targetCalories = 2000,
    profile,
    locale,
  } = options;

  const userGoal = profile?.goal ?? "maintain";
  const finalTargetMacros = options.targetMacros ?? defaultMacros(targetCalories, userGoal);

  try {
    const reply = (await ai.json(
      mealPlanPrompt({
        profile,
        targetCalories,
        mealsPerDay,
        dietaryPreference,
        allergies,
        avoidFoods: options.avoidFoods,
        monthlyBudget,
        currencySymbol: locale.currencySymbol,
        isIndianRegion: locale.isIndianRegion,
        targetMacros: finalTargetMacros,
        goal: userGoal,
      }),
      { timeoutMs: 90_000 }
    )) as Partial<DietPlan> | null;

    const meals = normalizeModelMeals(reply?.meals, deps);
    if (reply && meals.length > 0) {
      const totalMacros = sumMacros(meals);
      return {
        ...reply,
        id: deps.newId(),
        createdAt: deps.now(),
        dietaryPreference,
        culinaryPreference: culinaryPreference ?? profile?.culinaryPreference ?? "auto",
        allergies,
        monthlyBudget,
        meals,
        totalCalories:
          num(reply.totalCalories) ||
          Math.round(totalMacros.protein * 4 + totalMacros.carbs * 4 + totalMacros.fat * 9),
        totalMacros,
        goal: userGoal,
        targetMacros: finalTargetMacros,
        generator: undefined,
        budgetAnalysis: reply.budgetAnalysis ?? {
          estimatedMonthlyTotal: `~${formatCurrency(fallbackMonthlyAmount(monthlyBudget, locale), locale)} / mo`,
          budgetTier: budgetTierLabel(monthlyBudget),
          costSavingTips: [
            "Batch-cook staple grains and beans for weekly convenience.",
            "Use seasonal vegetables to minimize monthly grocery bills.",
          ],
        },
      };
    }
  } catch {
    // Model unavailable: the rules engine below makes the plan.
  }

  const { plan, violations } = generateRulesMealPlan({ ...options, targetMacros: finalTargetMacros }, deps);
  if (violations.length > 0) {
    console.warn(JSON.stringify({ event: "plan_quality_miss", kind: "meal", violations }));
  }
  return plan;
}

/**
 * Other meals that could take `meal`'s place: same slot, diet, allergies and
 * budget, sized to the same calories. Made by the rules engine, so they are
 * instant and work when the model is down.
 */
export function suggestMealSwaps(request: MealSwapRequest, count = 3, deps: EngineDeps = productionDeps): DietPlanMeal[] {
  return suggestRulesMealSwaps(request, deps, count);
}

const AISLES = new Set<FoodAisle>(["protein", "dairy", "grain", "veg", "fruit", "fat", "other"]);

/** Model output is untrusted: drop malformed meals and foods, fill in totals. */
function normalizeModelMeals(raw: unknown, deps: EngineDeps): DietPlanMeal[] {
  if (!Array.isArray(raw)) return [];
  const mealTypes = new Set(["breakfast", "lunch", "dinner", "snack"]);

  return raw.flatMap((entry): DietPlanMeal[] => {
    const meal = entry as Record<string, unknown>;
    if (typeof meal.name !== "string" || !Array.isArray(meal.foods)) return [];

    const foods: DietPlanMealFood[] = meal.foods.flatMap((rawFood): DietPlanMealFood[] => {
      const food = rawFood as Record<string, unknown>;
      if (typeof food.name !== "string") return [];
      const macros = (food.macros ?? {}) as Record<string, unknown>;
      return [
        {
          name: food.name,
          grams: num(food.grams),
          macros: { protein: num(macros.protein), fat: num(macros.fat), carbs: num(macros.carbs) },
          aisle: AISLES.has(food.aisle as FoodAisle) ? (food.aisle as FoodAisle) : undefined,
        },
      ];
    });
    if (foods.length === 0) return [];

    const totalMacros = sumMacros([{ foods }]);
    return [
      {
        id: deps.newId(),
        name: meal.name,
        mealType: mealTypes.has(meal.mealType as string)
          ? (meal.mealType as DietPlanMeal["mealType"])
          : undefined,
        foods,
        totalMacros,
        totalCalories:
          num(meal.totalCalories) ||
          Math.round(totalMacros.protein * 4 + totalMacros.carbs * 4 + totalMacros.fat * 9),
        estimatedCost: typeof meal.estimatedCost === "string" ? meal.estimatedCost : undefined,
      },
    ];
  });
}

function sumMacros(meals: { foods: DietPlanMealFood[] }[]): MacroNutrients {
  let protein = 0;
  let fat = 0;
  let carbs = 0;
  for (const meal of meals) {
    for (const food of meal.foods) {
      protein += food.macros.protein;
      fat += food.macros.fat;
      carbs += food.macros.carbs;
    }
  }
  const round = (n: number) => Math.round(n * 10) / 10;
  return { protein: round(protein), fat: round(fat), carbs: round(carbs) };
}

function budgetTierLabel(monthlyBudget: string): string {
  if (monthlyBudget === "budget") return "Budget-Friendly";
  if (monthlyBudget === "premium") return "Flexible / Premium";
  if (monthlyBudget === "moderate") return "Balanced / Moderate";
  return monthlyBudget;
}

function fallbackMonthlyAmount(monthlyBudget: string, locale: PlanLocale): number {
  if (monthlyBudget === "budget") return locale.isIndianRegion ? 3500 : 150;
  if (monthlyBudget === "premium") return locale.isIndianRegion ? 15000 : 500;
  return locale.isIndianRegion ? 7500 : 300;
}

function num(value: unknown): number {
  const n = typeof value === "number" ? value : typeof value === "string" ? parseFloat(value) : NaN;
  return Number.isFinite(n) && n > 0 ? n : 0;
}

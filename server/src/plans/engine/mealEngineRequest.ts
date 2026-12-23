/**
 * Request normalization, budget/cost estimation, bandit delta, avoid-term matching, and per-role gram bounds.
 */
import type { MealPlanRequest, PlanBanditContext } from "../../../../shared/api";
import { CITY_TIER_MULTIPLIER, CITY_TIERS, COOKED_MEALS, COOKING_MINUTES, DEFAULT_KITCHEN_APPLIANCES, INDIAN_REGIONS, LIFESTYLE_CONDITIONS, MEAL_COOKS, MENOPAUSE_STAGES, normalizeSkinConcerns, PANTRY_STAPLES, PRICED_STAPLES, type CityTier, type CookedMeal, type KitchenAppliance, type LifestyleCondition, type MacroNutrients, type MealCook, type Goal, type MenopauseStage, type PantryStaple, type PricedStaple, type StaplePrices } from "../../../../shared/domain";
import { kitchenRestricts } from "../../../../shared/plans/kitchen";
import type { DietaryPreference } from "../../../../shared/plans";
import { dailyNutrientTargets, emptyNutrients, nutrientsOf, type NutrientTargets, type PlanNutrients } from "../../../../shared/plans/nutrients";
import { adaptationState, type AdaptationWeek } from "../../../../shared/plans/adaptation";
import { type BudgetTier, type FoodTemplate, getFoodDatabaseForCulinary, type IndianSeason } from "../../../../shared/plans/regionalDatabases";
import { computeStepFloor } from "../../../../shared/planning/constraintParsers";
import type { FoodRole, MealType } from "./mealArchetypes";
import { round1 } from "../../../../shared/math";
import { isStaple, kcalPer100, mainIngredients, MAX_SOY_MEALS, tasteOf } from "./mealEngineFoodFacts";
import { kcalOf, round2 } from "./mealEngineNutrients";
import { GRAM_STEP } from "./mealEngineSolver";
import type { NormalizedMealRequest } from "./mealEngineTypes";



export const MEAT_DIETS: readonly DietaryPreference[] = ["none", "eggetarian"];

/** Monthly food budget per person, INR, for each named tier (matches the app's tiers). */
export const INDIA_MONTHLY_BUDGET: Record<BudgetTier, number> = { budget: 3500, moderate: 7500, premium: 15000 };

/** The day's food budget in INR: a named tier's amount, or a typed monthly amount, over 30 days. */
export function dailyBudgetInr(monthlyBudget: string): number | undefined {
  if (monthlyBudget === "budget" || monthlyBudget === "moderate" || monthlyBudget === "premium") {
    return INDIA_MONTHLY_BUDGET[monthlyBudget] / 30;
  }
  const amount = parseInt(monthlyBudget.replace(/[^0-9]/g, ""), 10);
  return Number.isFinite(amount) && amount > 0 ? amount / 30 : undefined;
}

export function normalizeMealRequest(request: MealPlanRequest, now?: number): NormalizedMealRequest {
  const goal: Goal = request.profile?.goal ?? "maintain";
  const targets = request.targetMacros ?? defaultMacros(request.targetCalories ?? 2000, goal);
  const preference = (request.culinaryPreference ?? request.profile?.culinaryPreference ?? "auto");
  const { resolvedCulinary } = getFoodDatabaseForCulinary(
    preference,
    request.profile?.country ?? request.locale.countryCode
  );

  // A fasting day is vegetarian whatever the usual diet; vegan and Jain stay as they are.
  const asked = request.dietaryPreference;
  const diet = request.fast === "fasting" && asked !== "vegan" && asked !== "jain" ? "vegetarian" : asked;
  const mainDiet = request.mainDiet;
  const allergies = [
    ...new Set(request.allergies.map((a) => a.toLowerCase().trim()).filter((a) => a && a !== "none")),
  ].sort();
  const avoid = expandAvoidTerms((request.avoidFoods ?? []).map((a) => a.toLowerCase().trim()).filter(Boolean));
  const sex = request.profile?.sex === "male" || request.profile?.sex === "female" ? request.profile.sex : undefined;
  const weight = request.profile?.weight;
  // Whole kilograms, so a weigh-in a few grams off doesn't reshuffle the plan.
  const weightKg = typeof weight === "number" && weight >= 25 && weight <= 300 ? Math.round(weight) : undefined;
  const appliances = request.profile?.kitchenAppliances;
  const kitchen = kitchenRestricts(appliances) ? [...new Set(appliances)].sort() : undefined;
  const inr = dailyBudgetInr(request.monthlyBudget);
  const dailyBudget = inr === undefined ? undefined : round2(inr);
  // Profiles come from clients: only a known region counts.
  const regionPick: unknown = request.profile?.indianRegion;
  const region = INDIAN_REGIONS.find((r) => r === regionPick);
  const days = request.fast === "fasting" || request.days === 1 ? 1 : 7;
  const owned: readonly KitchenAppliance[] = appliances?.length ? appliances : DEFAULT_KITCHEN_APPLIANCES;
  const pickedMeatDays: unknown = request.profile?.meatDays;
  const meatDays = Array.isArray(pickedMeatDays)
    ? [...new Set(pickedMeatDays.filter((d): d is number => Number.isInteger(d) && d >= 0 && d <= 6))].sort()
    : undefined;
  const time = cookingTime(request.profile?.cookingMinutes);
  const cooks = mealCooks(request.profile?.mealCooks);
  const monthNum = typeof request.month === "number" && Number.isFinite(request.month) ? Math.round(request.month) : undefined;
  const season =
    monthNum !== undefined && monthNum >= 1 && monthNum <= 12
      ? indianSeasonForMonth(monthNum)
      : undefined;
  const foodPreferences = normalizeFoodPreferences(request.foodPreferences);
  const rawStage: unknown = request.profile?.menopauseStage;
  const menopauseStage =
    sex === "female" && (MENOPAUSE_STAGES as readonly unknown[]).includes(rawStage)
      ? (rawStage as MenopauseStage)
      : undefined;
  const pickedPantry: unknown = request.profile?.pantryStaples;
  const pantry = Array.isArray(pickedPantry)
    ? [...new Set(pickedPantry.filter((s): s is PantryStaple => (PANTRY_STAPLES as readonly unknown[]).includes(s)))].sort()
    : undefined;
  const rawCityTier: unknown = request.profile?.cityTier;
  const cityTier = (CITY_TIERS as readonly unknown[]).includes(rawCityTier) ? (rawCityTier as CityTier) : undefined;
  const staplePrices = normalizeStaplePrices(request.profile?.staplePrices);
  const rawLifestyle: unknown = request.profile?.lifestyleConditions;
  const lifestyleConditions = Array.isArray(rawLifestyle)
    ? [
        ...new Set(
          rawLifestyle.filter((c): c is LifestyleCondition => (LIFESTYLE_CONDITIONS as readonly unknown[]).includes(c))
        ),
      ]
        .filter((c) => c !== "pcos" || sex === "female")
        .sort()
    : undefined;
  const skinConcerns = normalizeSkinConcerns(request.profile?.skinConcerns);
  const weekendBanking =
    (request.weekendBanking === true || request.profile?.weekendBanking === true) &&
    days === 7 &&
    request.fast !== "fasting";
  const ramzanMode =
    (request.ramzanMode === true || request.profile?.ramzanMode === true) &&
    request.fast !== "fasting";
  const mealCount = request.mealsPerDay === 2 ? 2 : request.mealsPerDay === 4 ? 4 : (request.mealsPerDay ?? 3) >= 5 ? 5 : 3;
  const skipBreakfast =
    (request.skipBreakfast ?? request.profile?.skipBreakfast) === true && !ramzanMode && mealCount <= 3;
  const stepFloor = computeStepFloor(request.profile);
  const startAt = request.profile?.adaptationStartedAt ?? request.profile?.phaseStartedAt;
  const adaptationWeek: AdaptationWeek =
    request.adaptationWeek ?? (now !== undefined && startAt !== undefined ? adaptationState(startAt, now).week : 4);

  return {
    diet,
    cuisine: resolvedCulinary,
    allergies,
    budget: budgetTier(request.monthlyBudget),
    goal,
    mealsPerDay: request.mealsPerDay === 2 ? 2 : request.mealsPerDay === 4 ? 4 : (request.mealsPerDay ?? 3) >= 5 ? 5 : 3,
    // Only when set, so every other plan keeps its seeds.
    ...(request.fast === "fasting" ? { fasting: true as const } : {}),
    targets: { protein: targets.protein, carbs: targets.carbs, fat: targets.fat },
    variant: Math.max(0, Math.min(1_000_000, Math.round(request.variant ?? 0))) || 0,
    ...(mainDiet && mainDiet !== diet ? { mainDiet } : {}),
    // Only when set, so plans without dislikes keep their seeds.
    ...(avoid.length > 0 ? { avoid } : {}),
    ...(sex || weightKg
      ? {
          person: {
            ...(sex ? { sex } : {}),
            ...(weightKg ? { weightKg } : {}),
            ...(menopauseStage ? { menopauseStage } : {}),
          },
        }
      : {}),
    // Only when it restricts the plan, so every other kitchen keeps its seeds.
    ...(kitchen ? { kitchen } : {}),
    ...(dailyBudget ? { dailyBudget } : {}),
    // Only when set, so plans for all of India keep their seeds.
    ...(region ? { region } : {}),
    days,
    ...(days === 7 && meatDays && meatDays.length < 7 && MEAT_DIETS.includes(diet) ? { meatDays } : {}),
    ...(time ? { time } : {}),
    ...(cooks ? { cooks } : {}),
    ...(request.profile?.travel?.active === true && request.profile.travel.foodSetup === "dining_out"
      ? { diningOut: true as const }
      : {}),
    pressureCooker: owned.includes("pressure_cooker"),
    ...(days === 7 && owned.includes("fridge") && request.profile?.leftovers === true ? { leftovers: true as const } : {}),
    ...(season ? { season } : {}),
    ...(foodPreferences ? { foodPreferences } : {}),
    ...(request.bandit ? { bandit: request.bandit } : {}),
    ...(pantry && pantry.length > 0 ? { pantry } : {}),
    ...(cityTier ? { cityTier } : {}),
    ...(staplePrices ? { staplePrices } : {}),
    ...(lifestyleConditions && lifestyleConditions.length > 0 ? { lifestyleConditions } : {}),
    ...(skinConcerns.length > 0 ? { skinConcerns } : {}),
    ...(weekendBanking ? { weekendBanking: true as const } : {}),
    ...(ramzanMode ? { ramzanMode: true as const } : {}),
    ...(skipBreakfast ? { skipBreakfast: true as const } : {}),
    stepFloor,
    ...(adaptationWeek < 4 ? { adaptationWeek } : {}),
  };
}

export const BASE_STAPLE_PER_100G: Record<PricedStaple, number> = {
  milk: 6,
  eggs: 15,
  paneer: 45,
  chicken: 28,
  whey: 220,
};

export const STAPLE_DIVISOR_TO_100G: Record<PricedStaple, number> = {
  milk: 10, // ₹ / litre
  eggs: 6, // ₹ / dozen (~600 g)
  paneer: 10, // ₹ / kg
  chicken: 10, // ₹ / kg
  whey: 10, // ₹ / kg
};

export function normalizeStaplePrices(raw: unknown): StaplePrices | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const out: StaplePrices = {};
  for (const key of PRICED_STAPLES) {
    const val = (raw as Record<string, unknown>)[key];
    if (typeof val === "number" && Number.isFinite(val) && val > 0 && val <= 20_000) {
      out[key] = round1(val);
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

export function stapleKeyForFood(food: FoodTemplate): PricedStaple | undefined {
  const lower = food.name.toLowerCase();
  if (food.isEgg || /\beggs?\b/.test(lower)) return "eggs";
  if (lower.includes("whey")) return "whey";
  if (lower.includes("paneer")) return "paneer";
  if (lower.includes("chicken")) return "chicken";
  if (food.isDairy && /\bmilk\b/.test(lower) && !lower.includes("paneer")) return "milk";
  return undefined;
}

/**
 * Effective cost per 100 g in the food list's currency, applying user local
 * staple overrides first and otherwise M_city (1.15x Tier-1, 1.00x Tier-2).
 */
export function effectiveCostPer100g(food: FoodTemplate, req: NormalizedMealRequest): number {
  if (!req.staplePrices && (!req.cityTier || req.cityTier === "tier2")) return food.costPer100g;
  const staple = req.staplePrices ? stapleKeyForFood(food) : undefined;
  const override = staple ? req.staplePrices?.[staple] : undefined;
  if (override !== undefined && staple) {
    const overridePer100g = override / STAPLE_DIVISOR_TO_100G[staple];
    return round2(food.costPer100g * (overridePer100g / BASE_STAPLE_PER_100G[staple]));
  }
  const multiplier = req.cityTier ? CITY_TIER_MULTIPLIER[req.cityTier] : 1;
  return multiplier === 1 ? food.costPer100g : round2(food.costPer100g * multiplier);
}

/** Maps a calendar month (1=Jan..12=Dec) to India's agricultural season. */
export function indianSeasonForMonth(month: number): IndianSeason {
  if (month >= 3 && month <= 6) return "summer";
  if (month >= 7 && month <= 10) return "monsoon";
  return "winter";
}

export function normalizeFoodPreferences(raw: Record<string, number> | undefined): Record<string, number> | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const entries = Object.entries(raw)
    .map(([k, v]) => [k.toLowerCase().trim().replace(/\s+/g, " "), Math.round(Math.max(-1, Math.min(1, v)) * 100) / 100] as const)
    .filter(([k, v]) => k.length > 0 && Number.isFinite(v) && v !== 0)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return entries.length > 0 ? Object.fromEntries(entries) : undefined;
}

export const UCB_EXPLORATION_C = 1.4;
export const RECENCY_MAX_PENALTY = 1.6;
export const BOREDOM_PENALTY = 6.5;
export const NEW_DROP_BOOST = 1.8;
export const AUTOPILOT_STAPLE_BOOST = 1.5;

/**
 * Computes Layer 3 & 4 bandit score delta for `EffectiveScore(m)`:
 * UCB exploration + 14-21d cross-week recency cooldown (bypassed by Autopilot Staples)
 * + 30d silent boredom cooldown + suppressed flavor/texture down-weighting + "+B_new".
 */
export function effectiveBanditScoreDelta(food: FoodTemplate, bandit: PlanBanditContext | undefined): number {
  if (!bandit) return 0;
  const name = food.name.toLowerCase();
  let delta = 0;

  // 1. UCB exploration term: c * sqrt(ln(T) / (1 + N_m))
  const total = bandit.totalExposures ?? 0;
  if (total > 1) {
    const nm = bandit.ucbCounts?.[name] ?? 0;
    delta += UCB_EXPLORATION_C * Math.sqrt(Math.log(Math.max(2, total)) / (1 + nm));
  }

  // 2. Autopilot Staples bypass cross-week recency penalty
  const isAutopilot = (bandit.autopilotStaples ?? []).some((s) => name === s || name.includes(s));
  if (isAutopilot) {
    delta += AUTOPILOT_STAPLE_BOOST;
  } else if (bandit.recentDaysAgo) {
    const daysAgo = bandit.recentDaysAgo[name] as number | undefined;
    if (daysAgo !== undefined && daysAgo >= 0 && daysAgo <= 21) {
      delta -= RECENCY_MAX_PENALTY * (1 - daysAgo / 21);
    }
  }

  // 3. 30-day silent boredom cooldown + flavor/texture tag suppression
  if ((bandit.boredomCooldowns ?? []).some((b) => name === b || name.includes(b))) {
    delta -= BOREDOM_PENALTY;
  }
  if (bandit.suppressedTags) {
    const foodTags = [...food.profile.flavors, ...food.profile.textures];
    for (const tag of foodTags) {
      const weight = bandit.suppressedTags[tag];
      if (weight && weight < 0) delta += 1.5 * weight;
    }
  }

  // 4. "+B_new" seasonal drop carousel boost
  if ((bandit.newThisWeekFoods ?? []).some((n) => name === n)) {
    delta += NEW_DROP_BOOST;
  }

  return Math.round(delta * 100) / 100;
}

/** The user's minutes per meal, from the profile; only the offered values count. */
export function cookingTime(picked: unknown): NormalizedMealRequest["time"] {
  if (typeof picked !== "object" || picked === null) return undefined;
  const valid = (n: unknown) => ((COOKING_MINUTES as readonly unknown[]).includes(n) ? (n as number) : undefined);
  const { weekday, weekend } = picked as Record<string, unknown>;
  const time = { ...(valid(weekday) ? { weekday: valid(weekday) } : {}), ...(valid(weekend) ? { weekend: valid(weekend) } : {}) };
  return Object.keys(time).length > 0 ? time : undefined;
}

/** Who makes which meal, from the profile; the user's own meals are left out. */
export function mealCooks(picked: unknown): NormalizedMealRequest["cooks"] {
  if (typeof picked !== "object" || picked === null) return undefined;
  const cooks: Partial<Record<CookedMeal, Exclude<MealCook, "self">>> = {};
  for (const meal of COOKED_MEALS) {
    const cook = (picked as Record<string, unknown>)[meal];
    if (cook !== "self" && (MEAL_COOKS as readonly unknown[]).includes(cook)) cooks[meal] = cook as Exclude<MealCook, "self">;
  }
  return Object.keys(cooks).length > 0 ? cooks : undefined;
}

/** Who makes a meal: the user unless the profile says otherwise. Snacks are always the user's. */
export function cookOf(req: NormalizedMealRequest, mealType: MealType): MealCook {
  return mealType === "snack" ? "self" : (req.cooks?.[mealType] ?? "self");
}

/** A meal from a mess, canteen or tiffin service: not cooked at home. */
export const isBought = (cook: MealCook) => cook === "mess" || cook === "tiffin";

/** The day's micronutrient, amino acid and fat-quality targets for the request. */
export function nutrientTargetsFor(req: NormalizedMealRequest): NutrientTargets {
  return dailyNutrientTargets({ ...req.person, kcal: kcalOf(req.targets) });
}

/** A food's tracked nutrients per 100 g (zeros for a food without a recipe, which a test forbids). */
export function foodNutrients(food: FoodTemplate): PlanNutrients {
  return nutrientsOf(food.name) ?? ZERO_NUTRIENTS;
}
export const ZERO_NUTRIENTS = emptyNutrients();

/**
 * Whether a food is one the user doesn't want: a term matches its name or
 * label as whole words, plurals included ("egg" matches "Boiled Eggs" but not
 * "Eggplant"; "brown rice" matches "Steamed Brown Rice").
 */
export function isAvoided(food: FoodTemplate, terms: readonly string[]): boolean {
  if (terms.length === 0) return false;
  const text = `${food.name} ${food.label}`;
  return terms.some((term) => avoidPattern(term).test(text));
}

/**
 * Names for the same food. A dislike naming any of them leaves out all, so
 * "Soya chunks" also drops "Masala Soy Nuts" and "Soya Keema", and
 * "karela" drops "Bitter Gourd". Words, matched whole like any dislike.
 */
export const AVOID_FAMILIES: readonly (readonly string[])[] = [
  ["soya", "soy", "soyabean", "soybean", "soya chunks", "soya keema", "soy nuts", "nutrela"],
  ["karela", "bitter gourd", "bitter melon"],
  ["baingan", "brinjal", "eggplant", "aubergine"],
  ["bhindi", "okra", "lady finger", "ladyfinger"],
  ["lauki", "bottle gourd", "doodhi", "dudhi"],
  ["tinda", "round gourd", "apple gourd"],
  ["arbi", "taro", "colocasia"],
  ["methi", "fenugreek"],
  ["palak", "spinach"],
  ["mushroom", "khumb"],
  ["shakarkandi", "sweet potato"],
  ["kaddu", "pumpkin"],
  ["mooli", "radish", "daikon"],
];

/**
 * Dislike terms, de-duplicated and sorted, with every other name of the same
 * food added (see `AVOID_FAMILIES`).
 */
export function expandAvoidTerms(terms: readonly string[]): string[] {
  const out = new Set(terms);
  for (const term of terms) {
    for (const family of AVOID_FAMILIES) {
      if (family.some((name) => avoidPattern(name).test(term))) {
        for (const name of family) out.add(name);
      }
    }
  }
  return [...out].sort();
}

export const avoidPatterns = new Map<string, RegExp>();
export function avoidPattern(term: string): RegExp {
  let re = avoidPatterns.get(term);
  if (!re) {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
    re = new RegExp(`(^|[^\\p{L}])${escaped}(e?s)?($|[^\\p{L}])`, "iu");
    avoidPatterns.set(term, re);
  }
  return re;
}

/** Named tiers pass through; amounts are bucketed for INR. */
export function budgetTier(monthlyBudget: string): BudgetTier {
  if (monthlyBudget === "budget" || monthlyBudget === "moderate" || monthlyBudget === "premium") return monthlyBudget;
  const amount = parseInt(monthlyBudget.replace(/[^0-9]/g, ""), 10);
  if (!Number.isFinite(amount)) return "moderate";
  const [low, high] = [5000, 12000];
  return amount < low ? "budget" : amount >= high ? "premium" : "moderate";
}

export function defaultMacros(targetCalories: number, goal: string): MacroNutrients {
  const split =
    goal === "lose"
      ? { protein: 0.25, fat: 0.22, carbs: 0.53 }
      : goal === "gain"
        ? { protein: 0.18, fat: 0.25, carbs: 0.57 }
        : { protein: 0.2, fat: 0.24, carbs: 0.56 };
  return {
    protein: Math.round((targetCalories * split.protein) / 4),
    fat: Math.round((targetCalories * split.fat) / 9),
    carbs: Math.round((targetCalories * split.carbs) / 4),
  };
}

export { kcalPer100, tasteOf, isStaple, mainIngredients };

/** High-protein vegan days (3200 kcal lose/maintain) allow a third soy meal to reach protein without excess fat. */
export const maxSoyMeals = (req: NormalizedMealRequest) =>
  req.diet === "vegan" && req.targets.protein >= 150 ? MAX_SOY_MEALS + 1 : MAX_SOY_MEALS;

// --- Portion limits -------------------------------------------------------------------

export type Limits = { min: number; max: number; maxKcal: number };

/** Grams per role; `maxKcal` caps dense foods (bread, nuts) below the gram cap. */
export const ROLE_LIMITS: Record<FoodRole, Limits> = {
  main_protein: { min: 60, max: 300, maxKcal: 650 },
  second_protein: { min: 50, max: 250, maxKcal: 450 },
  carb_base: { min: 40, max: 350, maxKcal: 650 },
  veg_side: { min: 80, max: 200, maxKcal: 200 },
  fruit: { min: 80, max: 150, maxKcal: 250 },
  fat_add: { min: 5, max: 30, maxKcal: 270 },
  fermented_side: { min: 50, max: 200, maxKcal: 150 },
  /** One cup. */
  drink: { min: 150, max: 150, maxKcal: 200 },
  /** A box of chana or a bowl of curd taken to the mess. */
  carry: { min: 40, max: 200, maxKcal: 300 },
};
export const SNACK_FAT_LIMITS: Limits = { min: 10, max: 40, maxKcal: 250 };

/**
 * Portions stay near a food's normal serving (`defaultGrams`): a main or a
 * carb base between 60% and 250% of it, a side legume up to 150%. So no 40 g
 * of rice or 60 g chicken main, and no 300 g of beans beside it.
 */
export const SERVING_RANGE: Partial<Record<FoodRole, [low: number, high: number]>> = {
  main_protein: [0.6, 2.5],
  carb_base: [0.6, 2.5],
  second_protein: [0.5, 1.5],
  // A side of kimchi or a bowl of dahi, not a plate of pickles.
  fermented_side: [0.6, 1.2],
  carry: [0.5, 1.5],
};

/**
 * Losing weight: vegetables are the cheapest volume there is, so the plate
 * gets more of them (up to 300 g a side) to stay full on fewer calories.
 * Gaining: a smaller side, so the plate isn't too filling to finish.
 */
export const VOLUME_VEG_LIMITS: Limits = { min: 120, max: 300, maxKcal: 200 };
export const LIGHT_VEG_LIMITS: Limits = { min: 60, max: 150, maxKcal: 150 };

export function gramBounds(food: FoodTemplate, role: FoodRole, mealType: MealType, goal?: Goal): [min: number, max: number] {
  const limits =
    role === "fat_add" && mealType === "snack"
      ? SNACK_FAT_LIMITS
      : role === "veg_side" && goal === "lose"
        ? VOLUME_VEG_LIMITS
        : role === "veg_side" && goal === "gain"
          ? LIGHT_VEG_LIMITS
          : ROLE_LIMITS[role];
  const step = (g: number) => Math.round(g / 5) * 5;
  const byKcal = Math.floor((limits.maxKcal * 100) / Math.max(1, kcalPer100(food)) / 5) * 5;
  let min = limits.min;
  let max = Math.min(limits.max, byKcal, food.maxGrams ?? Infinity);
  const range = SERVING_RANGE[role];
  if (range) {
    min = Math.max(min, step(food.defaultGrams * range[0]));
    max = Math.min(max, step(food.defaultGrams * range[1]));
  }
  const bounds: [number, number] = [Math.min(min, Math.max(limits.min, max)), Math.max(limits.min, max)];
  // A salty side (seaweed salad, kimchi as a side, olives) is a small dish,
  // not a bowl: at most SIDE_SODIUM_MG, even when weight loss wants volume.
  const sodium = foodNutrients(food).sodium;
  if ((role === "veg_side" || role === "fruit") && sodium > 0) {
    const cap = Math.max(GRAM_STEP * 4, Math.floor((SIDE_SODIUM_MG * 100) / sodium / GRAM_STEP) * GRAM_STEP);
    if (cap < bounds[1]) return [Math.min(bounds[0], cap), cap];
  }
  return bounds;
}

/** mg of sodium a vegetable or fruit side may bring before cooking salt. */
export const SIDE_SODIUM_MG = 350;

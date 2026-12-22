/**
 * Rules-based meal engine: builds a day of meals for the user's cuisine,
 * diet, allergies, budget, goal and macro targets, with no model. The same
 * request (and variant) always gives the same plan.
 *
 * Per attempt: pick an archetype per meal slot, fill its roles from the
 * allowed foods (hard filters, then a seeded pick among the best scored),
 * size every portion together so the day hits its macros, round, repair,
 * then validate. A failed attempt retries with the next sub-seed.
 */
import type {
  MealFeasibilityResult,
  MealPlanRequest,
  MealSwapRequest,
  PlanBanditContext,
  PlanLocale,
} from "../../../../shared/api";
import {
  CITY_TIER_MULTIPLIER,
  CITY_TIERS,
  COOKED_MEALS,
  COOKING_MINUTES,
  DEFAULT_KITCHEN_APPLIANCES,
  INDIAN_REGIONS,
  LIFESTYLE_CONDITIONS,
  MEAL_COOKS,
  MENOPAUSE_STAGES,
  normalizeSkinConcerns,
  PANTRY_STAPLES,
  PRICED_STAPLES,
  type CityTier,
  type CookedMeal,
  type IndianRegion,
  type KitchenAppliance,
  type LifestyleCondition,
  type MacroNutrients,
  type MealCook,
  type Goal,
  type MenopauseStage,
  type PantryStaple,
  type PricedStaple,
  type SkinConcern,
  type StaplePrices,
} from "../../../../shared/domain";
import { isLiquidMilkFood, skinFoodFocus, type SkinMicro } from "../../../../shared/skin/skinFood";
import { cookSpec, foodMinutes, mealMinutes } from "../../../../shared/plans/cookTime";
import { canCook, kitchenRestricts } from "../../../../shared/plans/kitchen";
import { foodMatchesPantry } from "../../../../shared/plans/pantry";
import type {
  DietPlan,
  DietPlanMeal,
  DietPlanMealFood,
  DietaryPreference,
  PlanWeekDay,
  Flavor,
  FoodAisle,
  Micronutrient,
  PlanNutrition,
  Texture,
} from "../../../../shared/plans";
import {
  addNutrients,
  aminoAcidScore,
  dailyNutrientTargets,
  emptyNutrients,
  FIBER_PER_1000_KCAL,
  LIFESTYLE_FIBER_PER_1000_KCAL,
  nutrientsOf,
  pairedAminoTargets,
  PLAN_NUTRIENTS,
  roundNutrients,
  FOOD_SODIUM_MAX_MG,
  PREBIOTIC_MIN_G,
  saltAllowance,
  type NutrientTargets,
  type PlanNutrientKey,
  type PlanNutrients,
} from "../../../../shared/plans/nutrients";
import {
  adaptationState,
  adaptationStateForWeek,
  rampedFiberBand,
  rampedFiberPer1000Kcal,
  rampedFiberPlentyRatio,
  rampedFiberSolverBand,
  rampedMealProteinSpread,
  rampedPrebioticMinG,
  type AdaptationWeek,
} from "../../../../shared/plans/adaptation";
import { FORTIFIABLE } from "../../../../shared/plans/foodNutrients";
import {
  type BudgetTier,
  type FoodCategory,
  type FoodTemplate,
  getFoodDatabaseForCulinary,
  INDIAN_FOOD_DATABASE,
  type IndianSeason,
  isFoodAllowed,
} from "../../../../shared/plans/regionalDatabases";
import { computeStepFloor } from "../../../../shared/planning/constraintParsers";
import type { EngineDeps } from "../../../../shared/planning/deps";
import {
  daySlots,
  MEAL_ARCHETYPES,
  rotateFlavorFirstVariant,
  type FoodRole,
  type MealArchetype,
  type MealType,
  type ResolvedCulinary,
  type RoleSpec,
} from "./mealArchetypes";
import { foodUnit } from "../../../../shared/food/foodUnits";
import { clamp, formatMoneyWhole, round1 } from "../../../../shared/math";
import { calorieFloor } from "../../../../shared/nutrition/computeCalorieTarget";
import { weekdayHoldKcal } from "../../../../shared/nutrition/dayTargets";
import macrosToKcal from "../../../../shared/nutrition/macrosToKcal";
import { hash32, mulberry32, pickTopK, stableStringify, weightedPick, type Rng } from "../../../../shared/planning/random";

/** Bump whenever the output for the same input changes on purpose. */
export const MEAL_ENGINE_VERSION = 25;
/**
 * Mixed into the random seeds. Kept apart from the version so a change that
 * only touches some plans (v15: Indian budgets and repeats) doesn't reshuffle
 * every other plan too. Bump it to reshuffle on purpose.
 */
const SEED_VERSION = 15;

const MAX_ATTEMPTS = 8;
const MAX_SWAP_VARIANTS = 12;

// --- Request normalization -------------------------------------------------------


type NormalizedMealRequest = {
  diet: DietaryPreference;
  cuisine: ResolvedCulinary;
  /** Lowercase, trimmed, sorted, without "none". */
  allergies: string[];
  budget: BudgetTier;
  goal: Goal;
  /** 2: Ramzan, Sehri and Iftar. */
  mealsPerDay: 2 | 3 | 4 | 5;
  targets: MacroNutrients;
  /** A fasting day: fasting foods only, vegetarian. */
  fasting?: true;
  variant: number;
  /** Set on a plan's vegetarian day: the main day's diet, whose foods it steers away from. */
  mainDiet?: DietaryPreference;
  /** Foods the user doesn't want, lowercase and sorted; absent when there are none. */
  avoid?: string[];
  /** Sex and body weight, which set the micronutrient and amino acid targets; absent when unknown. */
  person?: { sex?: "male" | "female"; weightKg?: number; menopauseStage?: MenopauseStage };
  /**
   * The user's appliances, sorted, when they can't cook everything (no stove
   * or induction); foods they can't make are left out. Absent otherwise.
   */
  kitchen?: KitchenAppliance[];
  /**
   * Most the day's food may cost, in the food list's currency (INR for the
   * Indian list, USD for the others). Set for users in India only.
   */
  dailyBudget?: number;
  /** Indian plans: the part of India whose food the plan leans towards. Absent: all of India. */
  region?: IndianRegion;
  /** 7: a week, each day different; 1: a single day (a fasting day). */
  days: 1 | 7;
  /**
   * Weekdays (0 = Sunday) meat, fish and eggs are eaten, when the diet has
   * them and some days are left out; the other days are vegetarian. Week plans only.
   */
  meatDays?: number[];
  /** Most minutes the user has to make a meal, weekdays and weekends. Absent: no limit. */
  time?: { weekday?: number; weekend?: number };
  /** Meals someone else makes; absent when the user makes them all. */
  cooks?: Partial<Record<CookedMeal, Exclude<MealCook, "self">>>;
  /** Travel mode with hotel / dining out: restricts to menu-available foods without carry boxes. */
  diningOut?: true;
  /** The kitchen has a pressure cooker: dal and rajma take a third of the time. */
  pressureCooker: boolean;
  /** Dinner cooked once and eaten again at the next weekday's lunch: week plans with a fridge. */
  leftovers?: true;
  /** Indian season derived from request.month. Absent when month is omitted. */
  season?: IndianSeason;
  /** Normalized per-food preference weights in [-1, 1]. Absent when empty. */
  foodPreferences?: Record<string, number>;
  /** Layers 3 & 4 UCB exploration, recency/boredom cooldowns & seasonal drops. */
  bandit?: PlanBanditContext;
  /** Everyday staples already at home. Absent when none picked. */
  pantry?: PantryStaple[];
  /** City tier price multiplier: tier1 = 1.15x, tier2 = 1.0x. Absent when unset. */
  cityTier?: CityTier;
  /** Local INR staple price overrides. Absent when empty. */
  staplePrices?: StaplePrices;
  /** Non-blocking doctor-cleared lifestyle conditions. */
  lifestyleConditions?: LifestyleCondition[];
  /** Skin concerns: food-first nudges (low-GI, liquid milk soft penalty, micronutrient focus). */
  skinConcerns?: SkinConcern[];
  /** Weekend Banking opt-in: up to 150 kcal off Mon-Fri, all of it given back on Saturday. */
  weekendBanking?: true;
  /** Ramzan schedule (Sehri / Iftar / optional Post-Taraweeh Snack). */
  ramzanMode?: true;
  /** Only when it applies (2 or 3 meals, not Ramzan), so other plans keep their seeds. */
  skipBreakfast?: true;
  /** Coupled NEAT daily step floor. */
  stepFloor: number;
  /** Gradual adaptation week (1–3 ramp; omitted when 4 / full targets so existing seeds stay stable). */
  adaptationWeek?: AdaptationWeek;
};

/** Diets that eat meat, fish or eggs on some days. */
const MEAT_DIETS: readonly DietaryPreference[] = ["none", "eggetarian"];

/** Monthly food budget per person, INR, for each named tier (matches the app's tiers). */
const INDIA_MONTHLY_BUDGET: Record<BudgetTier, number> = { budget: 3500, moderate: 7500, premium: 15000 };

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

const BASE_STAPLE_PER_100G: Record<PricedStaple, number> = {
  milk: 6,
  eggs: 15,
  paneer: 45,
  chicken: 28,
  whey: 220,
};

const STAPLE_DIVISOR_TO_100G: Record<PricedStaple, number> = {
  milk: 10, // ₹ / litre
  eggs: 6, // ₹ / dozen (~600 g)
  paneer: 10, // ₹ / kg
  chicken: 10, // ₹ / kg
  whey: 10, // ₹ / kg
};

function normalizeStaplePrices(raw: unknown): StaplePrices | undefined {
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

function stapleKeyForFood(food: FoodTemplate): PricedStaple | undefined {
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

function normalizeFoodPreferences(raw: Record<string, number> | undefined): Record<string, number> | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const entries = Object.entries(raw)
    .map(([k, v]) => [k.toLowerCase().trim().replace(/\s+/g, " "), Math.round(Math.max(-1, Math.min(1, v)) * 100) / 100] as const)
    .filter(([k, v]) => k.length > 0 && Number.isFinite(v) && v !== 0)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return entries.length > 0 ? Object.fromEntries(entries) : undefined;
}

const UCB_EXPLORATION_C = 1.4;
const RECENCY_MAX_PENALTY = 1.6;
const BOREDOM_PENALTY = 6.5;
const NEW_DROP_BOOST = 1.8;
const AUTOPILOT_STAPLE_BOOST = 1.5;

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
function cookingTime(picked: unknown): NormalizedMealRequest["time"] {
  if (typeof picked !== "object" || picked === null) return undefined;
  const valid = (n: unknown) => ((COOKING_MINUTES as readonly unknown[]).includes(n) ? (n as number) : undefined);
  const { weekday, weekend } = picked as Record<string, unknown>;
  const time = { ...(valid(weekday) ? { weekday: valid(weekday) } : {}), ...(valid(weekend) ? { weekend: valid(weekend) } : {}) };
  return Object.keys(time).length > 0 ? time : undefined;
}

/** Who makes which meal, from the profile; the user's own meals are left out. */
function mealCooks(picked: unknown): NormalizedMealRequest["cooks"] {
  if (typeof picked !== "object" || picked === null) return undefined;
  const cooks: Partial<Record<CookedMeal, Exclude<MealCook, "self">>> = {};
  for (const meal of COOKED_MEALS) {
    const cook = (picked as Record<string, unknown>)[meal];
    if (cook !== "self" && (MEAL_COOKS as readonly unknown[]).includes(cook)) cooks[meal] = cook as Exclude<MealCook, "self">;
  }
  return Object.keys(cooks).length > 0 ? cooks : undefined;
}

/** Who makes a meal: the user unless the profile says otherwise. Snacks are always the user's. */
function cookOf(req: NormalizedMealRequest, mealType: MealType): MealCook {
  return mealType === "snack" ? "self" : (req.cooks?.[mealType] ?? "self");
}

/** A meal from a mess, canteen or tiffin service: not cooked at home. */
const isBought = (cook: MealCook) => cook === "mess" || cook === "tiffin";

/** The day's micronutrient, amino acid and fat-quality targets for the request. */
export function nutrientTargetsFor(req: NormalizedMealRequest): NutrientTargets {
  return dailyNutrientTargets({ ...req.person, kcal: kcalOf(req.targets) });
}

/** A food's tracked nutrients per 100 g (zeros for a food without a recipe, which a test forbids). */
function foodNutrients(food: FoodTemplate): PlanNutrients {
  return nutrientsOf(food.name) ?? ZERO_NUTRIENTS;
}
const ZERO_NUTRIENTS = emptyNutrients();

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
const AVOID_FAMILIES: readonly (readonly string[])[] = [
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

const avoidPatterns = new Map<string, RegExp>();
function avoidPattern(term: string): RegExp {
  let re = avoidPatterns.get(term);
  if (!re) {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
    re = new RegExp(`(^|[^\\p{L}])${escaped}(e?s)?($|[^\\p{L}])`, "iu");
    avoidPatterns.set(term, re);
  }
  return re;
}

/** Named tiers pass through; amounts are bucketed for INR. */
function budgetTier(monthlyBudget: string): BudgetTier {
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

// --- Food facts ---------------------------------------------------------------------

export const kcalPer100 = (f: FoodTemplate) => macrosToKcal(f.macrosPer100g);

/** Poultry and red meat; protein-category foods that aren't fish or eggs count too. */
const isMeatFood = (f: FoodTemplate) =>
  f.isMeat === true || (f.category === "protein" && !f.isFishOrSeafood && !f.isEgg);

const isOil = (f: FoodTemplate) => f.macrosPer100g.fat >= 90;

/** Live cultures: dahi, yogurt, kimchi, kanji. */
const isProbiotic = (f: FoodTemplate) => f.profile.gut.includes("probiotic");

/** Sweet foods (yogurt, peanut butter) and savory ones (eggs, curries, tortillas) don't share a meal. */
export const tasteOf = (f: FoodTemplate): "sweet" | "savory" | "neutral" =>
  f.taste ?? (f.category === "protein" || f.category === "plant_protein" || f.category === "veg" ? "savory" : "neutral");

/**
 * A cooking oil of other parts of India only (mustard oil for a South Indian
 * plan). Oils are interchangeable, so these are left out, not just scored
 * down: ghee and the region's own oils are always there to take their place.
 */
const isOtherRegionsOil = (f: FoodTemplate, region: IndianRegion | undefined) =>
  region !== undefined && isOil(f) && f.regions !== undefined && !f.regions.includes(region);

/** Foods that are normal to eat at more than one meal: grains and cooking oil. */
export const isStaple = (f: FoodTemplate) =>
  isOil(f) || (f.category === "grain" && (f.profile.flavors.length === 0 || Boolean(f.fastingOnly)));

/** "Steamed Sweet Potato (Yaki-Imo)" -> "Steamed Sweet Potato". */
const shortName = (name: string) => name.replace(/\s*\(.*?\)/g, "").trim();

/**
 * Main ingredients that make two Indian dishes feel like the same meal again:
 * palak paneer at lunch and paneer bhurji at dinner, or palak twice. Matched
 * on the food's name. Chaas and curd rice aren't curd here: in much of India
 * buttermilk with every meal, or curd rice beside a bowl of dahi, is normal.
 */
const MAIN_INGREDIENTS: readonly [key: string, pattern: RegExp][] = [
  ["paneer", /\bpaneer\b/],
  ["palak", /\b(?:palak|spinach|saag)\b/],
  // Tofu is soy too: soya chunks at lunch and tofu at dinner is soy twice.
  ["soya", /\b(?:soya?|tofu)\b/],
  ["egg", /\b(?:eggs?|anda)\b/],
  ["chicken", /\bchicken\b/],
  ["fish", /\b(?:fish|rohu|surmai|prawns?|shrimp)\b/],
  ["chana", /\b(?:chole|chana|chickpeas?)\b/],
  ["rajma", /\b(?:rajma|kidney beans?)\b/],
  ["moong", /\bmoong\b/],
  ["curd", /\b(?:curd|dahi|yogh?urt)\b(?! rice)/],
];

/** A food's main ingredients (see MAIN_INGREDIENTS); empty for most foods. */
export function mainIngredients(food: FoodTemplate): string[] {
  const name = food.name.toLowerCase();
  return MAIN_INGREDIENTS.filter(([, pattern]) => pattern.test(name)).map(([key]) => key);
}

/**
 * Whether `food` shares a main ingredient with any of `others`. Only the
 * Indian list is checked. Plain staples (roti, rice, oil) have none, so they
 * repeat freely; a moong chilla still counts as moong.
 */
function sharesIngredient(food: FoodTemplate, others: readonly FoodTemplate[]): boolean {
  const mine = mainIngredients(food);
  if (mine.length === 0) return false;
  return others.some((o) => o !== food && mainIngredients(o).some((k) => mine.includes(k)));
}

/**
 * Soy (soya chunks, keema, soy nuts, tofu) in at most this many of an Indian
 * day's meals. Sharing an ingredient is only scored down, and vegan days kept
 * reaching for soy at three or four meals out of five: pulses,
 * chana, rajma, sprouts and besan take the other slots.
 */
const MAX_SOY_MEALS = 2;

/** High-protein vegan days (3200 kcal lose/maintain) allow a third soy meal to reach protein without excess fat. */
const maxSoyMeals = (req: NormalizedMealRequest) =>
  req.diet === "vegan" && req.targets.protein >= 150 ? MAX_SOY_MEALS + 1 : MAX_SOY_MEALS;

const isSoy = (f: FoodTemplate) => mainIngredients(f).includes("soya");

/** Meals with a soy food in them. */
function soyMeals(meals: readonly (readonly FoodTemplate[])[]): number {
  return meals.filter((foods) => foods.some(isSoy)).length;
}

const AISLE: Record<FoodCategory, FoodAisle> = {
  protein: "protein",
  plant_protein: "protein",
  dairy: "dairy",
  grain: "grain",
  veg: "veg",
  fruit: "fruit",
  fat: "fat",
  beverage: "other",
};

// --- Portion limits -------------------------------------------------------------------

type Limits = { min: number; max: number; maxKcal: number };

/** Grams per role; `maxKcal` caps dense foods (bread, nuts) below the gram cap. */
const ROLE_LIMITS: Record<FoodRole, Limits> = {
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
const SNACK_FAT_LIMITS: Limits = { min: 10, max: 40, maxKcal: 250 };

/**
 * Portions stay near a food's normal serving (`defaultGrams`): a main or a
 * carb base between 60% and 250% of it, a side legume up to 150%. So no 40 g
 * of rice or 60 g chicken main, and no 300 g of beans beside it.
 */
const SERVING_RANGE: Partial<Record<FoodRole, [low: number, high: number]>> = {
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
const VOLUME_VEG_LIMITS: Limits = { min: 120, max: 300, maxKcal: 200 };
const LIGHT_VEG_LIMITS: Limits = { min: 60, max: 150, maxKcal: 150 };

function gramBounds(food: FoodTemplate, role: FoodRole, mealType: MealType, goal?: Goal): [min: number, max: number] {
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
const SIDE_SODIUM_MG = 350;

// --- Scoring ----------------------------------------------------------------------------

/** Soft preferences when choosing a food for a role. Hard rules are filters, not scores. */
const SCORE_WEIGHTS = {
  /** Per place earlier in the role's category list. */
  categoryOrder: 1,
  /** Per cost tier away from the user's budget tier. */
  budgetFit: 1.2,
  /** Serving cost as a share of daily budget when on the budget tier. */
  budgetCost: 35,
  /** Protein share of kcal when losing; carb density of the carb base when gaining. */
  goalFit: 1.5,
  /** Protein share of kcal for protein roles, whatever the goal. */
  proteinDensity: 1,
  /** A grain or oil already eaten today (allowed, but variety is nicer). */
  stapleRepeat: 1,
  /** On the vegetarian day: a food the main day also has, anywhere / in the same meal. */
  mainDayUsed: 3.5,
  mainDaySameSlot: 5,
  /** Foods the user asked to leave out: picked only when nothing else fits. */
  avoid: 100,

  // Meal quality beyond macros (see "Meal quality" below).
  /**
   * Fibre per 100 g, up to 10 g (1.5x when losing weight), while the day is
   * under its fibre target; the same as a penalty once it is well over (past
   * about 2x the target, fibre brings bloating, not benefit).
   */
  fiber: 0.6,
  /** How filling the food is for its calories: rewarded when losing, the reverse (energy density) when gaining. */
  volume: 1.2,
  /** A texture the meal doesn't have yet, and its first crisp or crunchy element. */
  texture: 0.6,
  crunch: 0.5,
  /** Per flavor the meal doesn't have yet (up to 2), and sour or fresh beside a rich food. */
  flavor: 0.3,
  balance: 0.5,
  /** The day's first food with live cultures, and first with prebiotic fibre. */
  probiotic: 1,
  prebiotic: 0.4,
  /** Per micronutrient the day isn't covering yet (up to 4). */
  micros: 0.25,
  /**
   * Per share of the sodium or saturated fat limit the food would take the
   * day past LIMIT_NEAR of it: salty and rich foods give way to others
   * before the day is boxed in.
   */
  limit: 4,
  /** A food from the user's part of India; the same off for one from only other parts. */
  region: 2,
  /** Per time the dish is already planned on other days of the week. */
  weekRepeat: 2.0,
  /** A dish built on a main ingredient the week already buys (paneer, chana): one pack, two dishes. */
  reuse: 0.4,
  /** Per share of the user's minutes the meal would run over with the food. */
  time: 3,
  /** In-season Indian produce boost; off-season penalty. */
  season: 1.8,
  /** Learned user preference weight in [-1, 1] from logs and swaps. */
  preference: 12,
  /** Dish uses a home pantry staple: preferred over alternatives unless avoided or restricted. */
  pantry: 16,
} as const;

/** The share of a limit past which a food that adds to it starts losing points. */
const LIMIT_NEAR = 0.7;
/** Past this share of a limit, a food is picked only when nothing else fits. */
const LIMIT_PICK = 0.8;
/** kcal of a day of normal servings: portions scale from it to the day's target. */
const SERVING_DAY_KCAL = 2000;

const TIER_RANK: Record<BudgetTier, number> = { budget: 0, moderate: 1, premium: 2 };

type Context = {
  req: NormalizedMealRequest;
  /** Allowed foods, sorted by name. */
  pool: FoodTemplate[];
  /** Foods to leave out whenever anything else fits (see `isAvoided`). */
  avoid: readonly string[];
  mainDay?: { bySlot: readonly (ReadonlySet<string> | undefined)[]; all: ReadonlySet<string> };
  /** The day's nutrient targets (`nutrientTargetsFor`). */
  targets: NutrientTargets;
  /** Learned preference map, cached as a lowercase lookup set on bestDay (optional). */
  pantry?: ReadonlySet<PantryStaple>;
  /** The week so far, on a week plan. */
  week?: WeekState;
  /** The weekday being planned (0 = Sunday); absent for a single day. */
  weekday?: number;
  /** Last night's dishes that keep, for today's lunch. */
  leftovers?: readonly FoodTemplate[];
};

/** What the other days of a week plan already hold. */
type WeekState = {
  /** Times each dish (lowercase name) is planned on other days; dishes that repeat freely aren't counted. */
  counts: ReadonlyMap<string, number>;
  /** By slot: dishes in the same slot the day before and the day after. */
  neighbors: readonly (ReadonlySet<string> | undefined)[];
  /** Main ingredients the week already uses (see `mainIngredients`). */
  ingredients: ReadonlySet<string>;
  /** Weekly micronutrients trailing < 90% of rolling RDA so remaining days close the gap. */
  shortfallMicros?: ReadonlySet<PlanNutrientKey>;
};

/** Afternoon ~4 PM anti-craving snack slot index for 4- or 5-meal schedules. */
function antiCravingSlotIndex(req: Pick<NormalizedMealRequest, "mealsPerDay" | "fasting">): number {
  if (req.fasting || req.mealsPerDay < 4) return -1;
  return req.mealsPerDay === 4 ? 2 : 3;
}

export { computeStepFloor };

/** A dish at most this many days a week. */
export const MAX_WEEK_REPEATS = 2;

/**
 * Foods that may come back every day: plain roti and rice, oils and ghee,
 * fruit, chai, milk and curd. Nuts and seeds count as dishes: six kinds
 * cover a week of snacks. Everything else is a dish, kept to
 * MAX_WEEK_REPEATS days and never in the same slot two days running.
 */
export const repeatsFreely = (f: FoodTemplate) =>
  isOil(f) ||
  f.category === "beverage" ||
  f.category === "fruit" ||
  (f.category === "grain" && f.profile.flavors.length === 0) ||
  (f.category === "dairy" && EVERYDAY_DAIRY.test(f.name) && !DAIRY_DISH.test(f.name));
/** Dahi, chaas and milk come back every day; hung curd and paneer are dishes. */
const EVERYDAY_DAIRY = /\b(dahi|curd|chaas|buttermilk|milk|yogh?urt|kefir)\b/i;
const DAIRY_DISH = /\b(hung|chakka|strained|greek|labneh|paneer|rice|poha|shake)\b/i;

function weekNeighborBlocked(food: FoodTemplate, ctx: Context, slotIndex: number): boolean {
  const { week } = ctx;
  if (!week || repeatsFreely(food)) return false;
  return week.neighbors[slotIndex]?.has(food.name.toLowerCase()) === true;
}

/** Whether the week rules turn the dish down here: planned twice already, or in this slot yesterday or tomorrow. */
function weekBlocked(food: FoodTemplate, ctx: Context, slotIndex: number): boolean {
  const { week } = ctx;
  if (!week || repeatsFreely(food)) return false;
  const name = food.name.toLowerCase();
  return (week.counts.get(name) ?? 0) >= MAX_WEEK_REPEATS || week.neighbors[slotIndex]?.has(name) === true;
}

// --- Time and who cooks ------------------------------------------------

/** A snack is quick whatever the meals get: fruit, nuts, chai. */
const SNACK_MINUTES = 10;
/** A meal may run this far over the user's minutes before it is turned down: 15 -> 20, 30 -> 40. */
export const TIME_SLACK = 4 / 3;

/** Minutes the user has for the meal in a slot; undefined: no limit, or someone else makes it. */
function slotMinutes(req: NormalizedMealRequest, mealType: MealType, weekday?: number): number | undefined {
  if (!req.time || cookOf(req, mealType) !== "self") return undefined;
  const weekend = weekday === 0 || weekday === 6;
  const limit = weekend ? req.time.weekend : req.time.weekday;
  if (limit === undefined) return undefined;
  return mealType === "snack" ? Math.min(limit, SNACK_MINUTES) : limit;
}

/** Hands-on minutes the user's limit is measured in: dal in the cooker runs while they do the rest. */
const handsOn = (items: readonly { food: FoodTemplate; leftover?: true }[], req: NormalizedMealRequest) =>
  itemsMinutes(items, req).active;

/** Minutes to make a meal's foods, leftovers only reheated. */
function itemsMinutes(items: readonly { food: FoodTemplate; leftover?: true }[], req: NormalizedMealRequest) {
  return mealMinutes(items.map((it) => foodMinutes(it.food, req.pressureCooker, it.leftover === true)));
}

/** What a mess, canteen or tiffin service serves: everyday dishes, not premium or specialty foods. */
const isMessFood = (f: FoodTemplate) =>
  f.regions?.length !== 0 && f.costTier !== "premium" && !f.noStoveOnly && !NOT_MESS_FOOD.test(f.name);
/** Home or gym foods a hostel mess or tiffin service doesn't make. */
const NOT_MESS_FOOD = /\b(tofu|tikka|grilled|hung|chakka|overnight|oats|sattu|kanji|flax|egg white|soy nuts)\b/i;

/** Home/hostel-only dishes or raw cooking oils not ordered individually at hotels or restaurants. */
const NOT_DINING_OUT_FOOD =
  /\b(soya|soy nuts|hung|chakka|overnight|oats|sattu|kanji|flax|sprouted|matki usal|poriyal|lauki|tori|sweet potato|dahi poha|khaman dhokla|methi thepla|kettle|mustard oil|groundnut oil|coconut oil|gingelly oil)\b/i;
const isDiningOutFood = (f: FoodTemplate, diet: DietaryPreference) =>
  f.regions?.length !== 0 &&
  !NOT_DINING_OUT_FOOD.test(f.name) &&
  (!f.noStoveOnly || /\b(bread|milk|moongphali)\b/i.test(f.name)) &&
  (diet === "vegan" || !/\btofu\b/i.test(f.name));

/** Taken from home to a mess meal: bought ready or a few minutes' work, and keeps for a few hours. */
const isPortable = (f: FoodTemplate) => {
  const c = cookSpec(f);
  return c.active <= 5 && c.passive <= 12 && (c.keepsDays >= 1 || c.active === 0) && c.prep !== "marinate";
};

/** Whether any meal slot on the day is bought from a mess, canteen, tiffin, or restaurant. */
function hasBoughtSlot(req: NormalizedMealRequest): boolean {
  return daySlots(req.cuisine, req.mealsPerDay, req.ramzanMode, req.skipBreakfast).some((s) =>
    isBought(cookOf(req, s.mealType)),
  );
}

/** Whether `f` can be used in `mealType` given `req.kitchen` and `req.cooks`. */
function canUseInSlot(
  f: FoodTemplate,
  req: NormalizedMealRequest,
  mealType: MealType,
  role?: RoleSpec["role"],
): boolean {
  const bought = isBought(cookOf(req, mealType));
  if (req.diningOut) {
    if (!isDiningOutFood(f, req.diet)) return false;
    return bought ? true : !req.kitchen || canCook(f, req.kitchen);
  }
  if (bought && role !== "carry") return isMessFood(f);
  return !req.kitchen || canCook(f, req.kitchen);
}

/**
 * The fewest hands-on minutes each role still to fill can take: the time to
 * keep free so a slow main dish doesn't leave no room for the sabzi.
 */
function minutesToKeep(roles: readonly RoleSpec[], mealType: MealType, ctx: Context): number {
  let total = 0;
  for (const spec of roles) {
    if (spec.optional || spec.role === "carry") continue;
    let least = Infinity;
    for (const f of ctx.pool) {
      if (!spec.categories.includes(f.category) || !f.meals.includes(mealType)) continue;
      if (!canUseInSlot(f, ctx.req, mealType, spec.role)) continue;
      least = Math.min(least, foodMinutes(f, ctx.req.pressureCooker).active);
    }
    if (least !== Infinity) total += least;
  }
  return total;
}

/** The protein a mess meal gets from home: roasted chana, sprouts, curd, paneer, boiled eggs. */
const CARRY_ROLE: RoleSpec = { role: "carry", categories: ["plant_protein", "dairy", "protein", "fat"], optional: true, minProtein: 7 };
/** A carried food must be a protein food, not nuts: at least this share of its calories from protein. */
const CARRY_PROTEIN_SHARE = 0.18;

/**
 * Learned user preference in [-1, 1] for `food`: checks full name, short
 * name, label, and whole-word matches (so "oats" matches oatmeal/oats khichdi).
 */
function foodPreferenceWeight(food: FoodTemplate, prefs?: Record<string, number>): number {
  if (!prefs) return 0;
  const full = food.name.toLowerCase();
  if (Object.hasOwn(prefs, full)) return prefs[full];
  const short = shortName(food.name).toLowerCase();
  if (Object.hasOwn(prefs, short)) return prefs[short];
  const label = food.label.toLowerCase();
  if (Object.hasOwn(prefs, label)) return prefs[label];
  let matched = 0;
  for (const [term, weight] of Object.entries(prefs)) {
    if (term.length < 3) continue;
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (new RegExp(`\\b${escaped}\\b`, "i").test(full) && Math.abs(weight) > Math.abs(matched)) {
      matched = weight;
    }
  }
  return matched;
}

function scoreFood(
  food: FoodTemplate,
  spec: RoleSpec,
  ctx: Context,
  slotIndex: number,
  usedToday: ReadonlySet<string>,
  meal: readonly FoodTemplate[],
  day: DayCoverage
): number {
  const W = SCORE_WEIGHTS;
  const name = food.name.toLowerCase();
  const kcal = Math.max(1, kcalPer100(food));
  const proteinShare = (food.macrosPer100g.protein * 4) / kcal;

  let score = W.categoryOrder * (spec.categories.length - 1 - spec.categories.indexOf(food.category));
  const tierDiff = Math.abs(TIER_RANK[food.costTier] - TIER_RANK[ctx.req.budget]);
  score -= (ctx.req.budget === "budget" && ctx.req.dailyBudget !== undefined ? W.budgetFit * 4 : W.budgetFit) * tierDiff;
  if (ctx.req.budget === "budget" && ctx.req.dailyBudget !== undefined) {
    const servingCost = (effectiveCostPer100g(food, ctx.req) * food.defaultGrams) / 100;
    score -= W.budgetCost * (servingCost / ctx.req.dailyBudget);
  }
  if (spec.role === "main_protein" || spec.role === "second_protein") score += W.proteinDensity * proteinShare;
  if (ctx.req.goal === "lose" && (spec.role === "main_protein" || spec.role === "carb_base")) {
    score += W.goalFit * proteinShare;
  }
  if (ctx.req.goal === "gain" && spec.role === "carb_base") score += W.goalFit * (food.macrosPer100g.carbs / 100);
  if (usedToday.has(name)) score -= W.stapleRepeat;
  if (ctx.mainDay?.bySlot[slotIndex]?.has(name)) score -= W.mainDaySameSlot;
  else if (ctx.mainDay?.all.has(name)) score -= W.mainDayUsed;
  if (isAvoided(food, ctx.avoid)) score -= W.avoid;
  score += W.region * regionFit(food, ctx.req.region);
  if (ctx.req.season && food.seasons?.length) {
    const outOfSeason = !food.seasons.includes(ctx.req.season);
    const hardMismatch = ctx.req.season === "winter" && food.seasons.length === 1 && food.seasons[0] === "summer";
    score += outOfSeason ? -W.season * (hardMismatch ? 8 : 1) : W.season;
  }
  const pref = foodPreferenceWeight(food, ctx.req.foodPreferences);
  if (pref !== 0) score += W.preference * pref;
  if (ctx.req.bandit) score += effectiveBanditScoreDelta(food, ctx.req.bandit);
  if (ctx.pantry && foodMatchesPantry(food.name, ctx.pantry)) score += W.pantry;
  if (ctx.week && !repeatsFreely(food)) {
    score -= W.weekRepeat * (ctx.week.counts.get(name) ?? 0);
    const week = ctx.week;
    const reuseBoost = week.ingredients.size >= 16 ? W.reuse * 2.5 : W.reuse;
    if (mainIngredients(food).some((k) => week.ingredients.has(k))) score += reuseBoost;
  }
  if (prefersLowGi(ctx.req)) {
    // Prioritize higher-fiber / lower-GI staples & protein pairing; penalize refined/sugary low-fiber carbs.
    // Shared between lifestyle conditions and skin concerns so PCOS + acne applies once.
    // During Weeks 1–3, stop boosting extra high-fibre foods once the ramped daily target is met.
    const wantMoreFiber = (ctx.req.adaptationWeek ?? 4) === 4 || day.fiber < day.fiberTarget;
    if ((wantMoreFiber && food.profile.fiber >= 4) || proteinShare >= 0.22) score += 0.6;
    if (ctx.req.lifestyleConditions?.length && (spec.role === "fat_add" || food.macrosPer100g.fat >= 8)) {
      score += 0.8;
    }
    if (food.macrosPer100g.carbs >= 20 && food.profile.fiber < 2 && (food.profile.sugar >= 6 || /white rice|poha|bread|rusk|namkeen/i.test(food.name))) {
      score -= 1.2;
    }
  }
  const milkPenalty = milkSoftPenaltyFor(ctx.req, food.name);
  if (milkPenalty > 0) score -= milkPenalty;
  // Avoid high-caffeine drinks (e.g. filter coffee) in afternoon/evening snacks for PCOS/skin profiles.
  if (prefersLowGi(ctx.req) && ctx.req.mealsPerDay >= 4 && slotIndex >= 2 && foodNutrients(food).caffeine >= 30) {
    score -= 4;
  }
  return score + qualityScore(food, spec.role, ctx.req.goal, meal, day, ctx.targets, hasMicroFocus(ctx.req), ctx.week?.shortfallMicros, rampedFiberPlentyRatio(adaptationStateForWeek(ctx.req.adaptationWeek ?? 4)), skinFocusMicroKeys(ctx.req)) - limitPenalty(food, day, ctx);
}

/**
 * The larger share of the sodium and saturated fat limits the day would reach
 * with a normal serving of the food, at the day's portion scale. (Upper
 * intake levels, like calcium's, are left to the portion solver: steering
 * away from tofu and dairy early costs more variety than it saves.)
 */
function limitShare(food: FoodTemplate, day: DayCoverage, ctx: Context): number {
  const kcal = kcalOf(ctx.req.targets);
  const scale = kcal / SERVING_DAY_KCAL;
  const per100 = foodNutrients(food);
  let worst = 0;
  for (const key of ["sodium", "sfa"] as const) {
    const max = key === "sodium" ? FOOD_SODIUM_MAX_MG : sfaLimit(kcal);
    if (per100[key] <= 0) continue;
    worst = Math.max(worst, ((day.nutrients[key] + (per100[key] * food.defaultGrams) / 100) * scale) / max);
  }
  return worst;
}

function limitPenalty(food: FoodTemplate, day: DayCoverage, ctx: Context): number {
  const share = limitShare(food, day, ctx);
  return share > LIMIT_NEAR ? SCORE_WEIGHTS.limit * (share - LIMIT_NEAR) : 0;
}

// --- Meal quality ------------------------------------------------------------------------
//
// Macros make a plan correct; these make it a meal worth eating. Foods are
// rewarded for fibre, for filling you up when losing weight (or packing energy
// in when gaining), for adding a texture or flavor the meal lacks, for cutting
// rich food with something sour or fresh, and for bringing the day gut-friendly
// foods and micronutrients it doesn't have yet.

/** kcal per gram of food. */
const energyDensity = (f: FoodTemplate) => kcalPer100(f) / 100;

/**
 * How filling a food is for its calories, about 0-1.6: low energy density
 * (water and bulk), fibre and protein all keep you full.
 */
function fullness(f: FoodTemplate): number {
  const proteinShare = (f.macrosPer100g.protein * 4) / Math.max(1, kcalPer100(f));
  return 1 - Math.min(energyDensity(f), 4) / 4 + Math.min(f.profile.fiber, 10) / 20 + proteinShare / 2;
}

/** More than 45% of its calories from fat: salmon, eggs, cheese, avocado, nuts. */
const isRich = (f: FoodTemplate) => (f.macrosPer100g.fat * 9) / Math.max(1, kcalPer100(f)) > 0.45;
const isBright = (f: FoodTemplate) => f.profile.flavors.includes("sour") || f.profile.flavors.includes("fresh");
const isCrisp = (t: Texture) => t === "crispy" || t === "crunchy";
const isCreamySoft = (t: Texture) => t === "creamy" || t === "soft";
const PREBIOTIC_TARGET_SCORE = 1.5;

/** What the day's foods so far already bring, estimated at normal servings. */
type DayCoverage = {
  /** Vitamins and minerals, in their units. */
  nutrients: PlanNutrients;
  probiotic: boolean;
  prebiotic: boolean;
  prebioticScore: number;
  hasCrunchy: boolean;
  hasCreamySoft: boolean;
  fiber: number;
  fiberTarget: number;
};

/** Past this share of the fibre target, more fibre counts against a food. */
const FIBER_PLENTY = 1.6;

/** Vitamins and minerals with a daily minimum: the ones a food can help a day reach. */
const MICRO_KEYS: PlanNutrientKey[] = [
  "vitA", "vitD", "vitE", "vitK", "vitC", "thiamin", "riboflavin", "niacin", "pantothenic", "b6", "folate", "b12", "choline",
  "calcium", "iron", "magnesium", "phosphorus", "potassium", "zinc", "copper", "manganese", "selenium",
];
/** Combined low-GI preference so PCOS + acne applies the bonus/penalty once. */
export function prefersLowGi(
  req: Pick<NormalizedMealRequest, "lifestyleConditions" | "skinConcerns">,
): boolean {
  return Boolean(req.lifestyleConditions?.length) || skinFoodFocus(req.skinConcerns).lowGi;
}

const MILK_PENALTY_EXEMPT_DIETS = new Set<DietaryPreference>(["vegetarian", "vegan", "jain"]);

/**
 * Small score nudge against liquid milk only when acne is chosen and the user
 * isn't relying on dairy as a core vegetarian/vegan/Jain protein source.
 */
export function milkSoftPenaltyFor(
  req: Pick<NormalizedMealRequest, "diet" | "skinConcerns">,
  foodName: string,
): number {
  if (MILK_PENALTY_EXEMPT_DIETS.has(req.diet)) return 0;
  if (!skinFoodFocus(req.skinConcerns).milkSoftPenalty) return 0;
  return isLiquidMilkFood(foodName) ? 0.5 : 0;
}

const SKIN_MICRO_KEYS: Record<SkinMicro, readonly PlanNutrientKey[]> = {
  zinc: ["zinc"],
  omega3: ["ala", "epa", "dha"],
  vitaminC: ["vitC"],
  vitaminA: ["vitA"],
  vitaminE: ["vitE"],
};

function skinFocusMicroKeys(req: Pick<NormalizedMealRequest, "skinConcerns">): ReadonlySet<PlanNutrientKey> | undefined {
  const micros = skinFoodFocus(req.skinConcerns).boostMicros;
  if (micros.length === 0) return undefined;
  const out = new Set<PlanNutrientKey>();
  for (const m of micros) {
    for (const key of SKIN_MICRO_KEYS[m]) out.add(key);
  }
  return out;
}

/** A serving that gives this share of a nutrient's daily target is a good source of it. */
const GOOD_SOURCE = 0.15;
/** Common shortfall nutrients for Indian vegetarian/Jain/vegan/eggetarian diets. */
const INDIAN_VEG_FOCUS_DIETS = new Set<DietaryPreference>(["vegetarian", "jain", "vegan", "eggetarian"]);
const INDIAN_VEG_FOCUS_MICROS = new Set<PlanNutrientKey>(["iron", "b12", "calcium", "vitD"]);
const FOCUS_MICRO_WEIGHT = 2;
const hasVegMicroFocus = (req: Pick<NormalizedMealRequest, "diet">) =>
  INDIAN_VEG_FOCUS_DIETS.has(req.diet);
const hasMicroFocus = (req: Pick<NormalizedMealRequest, "diet" | "person" | "skinConcerns">) =>
  hasVegMicroFocus(req) || req.person?.menopauseStage !== undefined || (skinFocusMicroKeys(req)?.size ?? 0) > 0;

function coverageOf(
  foods: readonly FoodTemplate[],
  targetKcal = 0,
  per1000Kcal = FIBER_PER_1000_KCAL
): DayCoverage {
  const nutrients = emptyNutrients();
  let prebioticGrams = 0;
  let distinctPrebiotic = 0;
  const seenPrebiotic = new Set<string>();
  for (const f of foods) {
    addNutrients(nutrients, foodNutrients(f), f.defaultGrams);
    if (f.profile.gut.includes("prebiotic")) {
      prebioticGrams += f.defaultGrams;
      if (!seenPrebiotic.has(f.name)) {
        seenPrebiotic.add(f.name);
        distinctPrebiotic++;
      }
    }
  }
  return {
    nutrients,
    probiotic: foods.some((f) => f.profile.gut.includes("probiotic")),
    prebiotic: distinctPrebiotic > 0,
    prebioticScore: distinctPrebiotic + (prebioticGrams >= 100 ? 0.5 : 0),
    hasCrunchy: foods.some((f) => f.profile.textures.some(isCrisp)),
    hasCreamySoft: foods.some((f) => f.profile.textures.some(isCreamySoft)),
    fiber: foods.reduce((sum, f) => sum + (f.profile.fiber * f.defaultGrams) / 100, 0),
    fiberTarget: (per1000Kcal * targetKcal) / 1000,
  };
}

/** Vitamins and minerals the day hasn't reached yet that a normal serving of the food is a good source of. */
function microGapsFilled(
  food: FoodTemplate,
  day: DayCoverage,
  targets: NutrientTargets,
  focus = false,
  weeklyShortfalls?: ReadonlySet<PlanNutrientKey>,
  skinMicros?: ReadonlySet<PlanNutrientKey>,
): number {
  const per100 = foodNutrients(food);
  let count = 0;
  for (const key of MICRO_KEYS) {
    const min = targets[key]?.min;
    if (!min || day.nutrients[key] >= min) continue;
    if ((per100[key] * food.defaultGrams) / 100 >= min * GOOD_SOURCE) {
      count += (focus && INDIAN_VEG_FOCUS_MICROS.has(key)) || weeklyShortfalls?.has(key) || skinMicros?.has(key) ? FOCUS_MICRO_WEIGHT : 1;
    }
  }
  if (skinMicros?.has("ala") && food.profile.richIn.includes("omega3")) {
    count += FOCUS_MICRO_WEIGHT;
  }
  return count;
}

const VOLUME_ROLES = new Set<FoodRole>(["main_protein", "second_protein", "carb_base", "veg_side", "fruit"]);

function qualityScore(
  food: FoodTemplate,
  role: FoodRole,
  goal: Goal,
  meal: readonly FoodTemplate[],
  day: DayCoverage,
  targets: NutrientTargets,
  focus = false,
  weeklyShortfalls?: ReadonlySet<PlanNutrientKey>,
  fiberPlenty = FIBER_PLENTY,
  skinMicros?: ReadonlySet<PlanNutrientKey>,
): number {
  const W = SCORE_WEIGHTS;
  const p = food.profile;
  const fiber = W.fiber * (Math.min(p.fiber, 10) / 10);
  let score = 0;
  if (day.fiber < day.fiberTarget) score += fiber * (goal === "lose" ? 1.5 : 1);
  else if (day.fiber > day.fiberTarget * fiberPlenty) score -= fiber * (fiberPlenty < 1.5 ? 2.5 : 1);

  if (goal === "lose" && VOLUME_ROLES.has(role)) score += W.volume * fullness(food);
  if (goal === "gain" && (role === "carb_base" || role === "fat_add")) score += (W.volume / 2) * (Math.min(energyDensity(food), 4) / 4);

  const textures = new Set(meal.flatMap((f) => f.profile.textures));
  if (p.textures.some((t) => !textures.has(t))) score += W.texture;
  if (meal.length > 0 && p.textures.some(isCrisp) && ![...textures].some(isCrisp)) score += W.crunch;
  if (!day.hasCrunchy && p.textures.some(isCrisp)) score += W.crunch;
  if (!day.hasCreamySoft && p.textures.some(isCreamySoft)) score += W.crunch;

  const flavors = new Set(meal.flatMap((f) => f.profile.flavors));
  score += W.flavor * Math.min(2, p.flavors.filter((f) => !flavors.has(f)).length);
  if ((isBright(food) && meal.some(isRich) && !meal.some(isBright)) || (isRich(food) && meal.some(isBright) && !meal.some(isRich))) {
    score += W.balance;
  }

  if (!day.probiotic && p.gut.includes("probiotic")) score += W.probiotic;
  if (day.prebioticScore < PREBIOTIC_TARGET_SCORE && p.gut.includes("prebiotic")) score += W.prebiotic;
  score += W.micros * Math.min(focus || (weeklyShortfalls?.size ?? 0) > 0 || (skinMicros?.size ?? 0) > 0 ? 6 : 4, microGapsFilled(food, day, targets, focus, weeklyShortfalls, skinMicros));
  return score;
}

// --- Choosing foods ---------------------------------------------------------------------

type Item = {
  food: FoodTemplate;
  role: FoodRole;
  optional: boolean;
  bounds: [number, number];
  grams: number;
  /** Every allowed food for the role, for the improvement pass. */
  alternatives: FoodTemplate[];
  /** Last night's dish, reheated: never swapped. */
  leftover?: true;
};

type DraftMeal = {
  slotIndex: number;
  mealType: MealType;
  archetype: MealArchetype;
  items: Item[];
  target: MacroNutrients;
};

/**
 * Fills an archetype's roles, or returns null when a required role has no
 * food (or, without `allowRepeats`, only foods already eaten today).
 */
const STANDALONE_ONE_POT = /\b(?:khichdi|curd rice|dahi poha)\b/i;
const CHAAT_DISH = /\bchaat\b/i;
const CURRY_OR_GRAVY = /\b(?:sambar|rasam|curry|jhol|rajma|chole|kadhi|korma|gravy|masala)\b/i;
const NOT_CURRY_GRAVY = /\b(?:khichdi|poha|upma|oats|roti|paratha|thepla|chilla|dosa|idli|rice|paneer tikka|soy nuts)\b/i;
const SABZI_DISH = /\b(?:sabzi|saag)\b/i;
const BREAKFAST_TIFFIN_OR_SIDE = /\b(?:idli|dosa|upma|thepla|poha|dhokla|shakarkandi|sweet potato|kanji)\b/i;

const isStandaloneOnePot = (f: FoodTemplate) => STANDALONE_ONE_POT.test(f.name);
const isChaat = (f: FoodTemplate) => CHAAT_DISH.test(f.name);
const isCurryOrGravy = (f: FoodTemplate) => CURRY_OR_GRAVY.test(f.name) && !NOT_CURRY_GRAVY.test(f.name);
const isSabzi = (f: FoodTemplate) => SABZI_DISH.test(`${f.name} ${f.label}`);
const isBreakfastTiffinOrSide = (f: FoodTemplate) => BREAKFAST_TIFFIN_OR_SIDE.test(f.name);

function hasDisjointRegions(a: FoodTemplate, b: FoodTemplate): boolean {
  const bRegions = b.regions;
  if (!a.regions?.length || !bRegions?.length) return false;
  return !a.regions.some((r) => bRegions.includes(r));
}

/**
 * Culinary pairing rules: prevent jarring combinations like fish curry with
 * south Indian sambar/idli/thepla, one-pot khichdi or curd rice with heavy
 * curries, or chaat alongside cooked curries/sabzi/one-pot rice.
 */
export function areFoodsCompatible(a: FoodTemplate, b: FoodTemplate): boolean {
  if (a === b) return false;
  const check = (x: FoodTemplate, y: FoodTemplate): boolean => {
    if (isStandaloneOnePot(x) && (y.isFishOrSeafood || y.isMeat || isCurryOrGravy(y) || isChaat(y) || isSabzi(y))) {
      return false;
    }
    if (
      isChaat(x) &&
      (y.isFishOrSeafood || y.isMeat || isStandaloneOnePot(y) || isCurryOrGravy(y) || isSabzi(y) || isBreakfastTiffinOrSide(y))
    ) {
      return false;
    }
    if (x.isFishOrSeafood && (isStandaloneOnePot(y) || isChaat(y) || isBreakfastTiffinOrSide(y))) {
      return false;
    }
    if (isCurryOrGravy(x) && isCurryOrGravy(y) && hasDisjointRegions(x, y)) {
      return false;
    }
    if (x.isFishOrSeafood && isCurryOrGravy(y) && /\b(?:sambar|rasam|kadhi|rajma|chole)\b/i.test(y.name)) {
      return false;
    }
    return true;
  };
  return check(a, b) && check(b, a);
}

/**
 * Whether a food can join a meal's other foods: sweet and savory foods never
 * share a meal, and dishes must pass culinary compatibility checks.
 */
function fitsWith(
  food: FoodTemplate,
  others: readonly FoodTemplate[],
): boolean {
  const taste = tasteOf(food);
  if (sharesIngredient(food, others)) return false;
  return others.every(
    (o) =>
      areFoodsCompatible(food, o) &&
      !(taste !== "neutral" && tasteOf(o) !== "neutral" && tasteOf(o) !== taste)
  );
}

/** Where the portion solver starts: the normal serving; more vegetables when losing weight, fewer when gaining. */
const VEG_START: Record<Goal, number> = { lose: 1.5, maintain: 1, gain: 0.8 };

function startGrams(food: FoodTemplate, role: FoodRole, bounds: [number, number], goal: Goal): number {
  const grams = role === "veg_side" ? food.defaultGrams * VEG_START[goal] : food.defaultGrams;
  return clamp(Math.round(grams / GRAM_STEP) * GRAM_STEP, ...bounds);
}

function fillRoles(
  archetype: MealArchetype,
  ctx: Context,
  slotIndex: number,
  usedToday: ReadonlySet<string>,
  rng: Rng,
  allowRepeats: boolean
): Item[] | null {
  const items: Item[] = [];
  const dayFoods = ctx.pool.filter((f) => usedToday.has(f.name.toLowerCase()));
  const bought = isBought(cookOf(ctx.req, archetype.mealType));
  const budget = slotMinutes(ctx.req, archetype.mealType, ctx.weekday);
  // A mess meal gets a protein from home beside it; dining-out orders from the menu.
  const roles =
    bought && !ctx.req.diningOut && archetype.mealType !== "snack"
      ? [...archetype.roles, CARRY_ROLE]
      : archetype.roles;
  // Last night's dal, at lunch: cooked once, eaten twice.
  const leftovers = archetype.mealType === "lunch" && !bought ? (ctx.leftovers ?? []) : [];

  for (const [roleIndex, spec] of roles.entries()) {
    const alternatives = ctx.pool.filter(
      (f) =>
        spec.categories.includes(f.category) &&
        // Roasted chana is a snack food, and still what goes in the box for the mess.
        (spec.role === "carry" || f.meals.includes(archetype.mealType)) &&
        !(spec.exclude && isMeatFood(f)) &&
        !(spec.exclude === "meat_fish" && f.isFishOrSeafood) &&
        !(spec.noOil && isOil(f)) &&
        !(isOtherRegionsOil(f, ctx.req.region) && !(ctx.pantry && foodMatchesPantry(f.name, ctx.pantry))) &&
        f.macrosPer100g.protein >= (spec.minProtein ?? 0) &&
        !(spec.starchy && f.macrosPer100g.carbs < f.macrosPer100g.protein) &&
        !(spec.probiotic && !f.profile.gut.includes("probiotic")) &&
        !(f.fermentedSideOnly && spec.role !== "fermented_side") &&
        canUseInSlot(f, ctx.req, archetype.mealType, spec.role) &&
        (spec.role !== "carry" ||
          (isPortable(f) && (f.macrosPer100g.protein * 4) / Math.max(1, kcalPer100(f)) >= CARRY_PROTEIN_SHARE))
    );
    if (spec.probiotic && coverageOf([...dayFoods, ...items.map((it) => it.food)]).probiotic) continue;
    const fitting = alternatives.filter((f) => fitsWith(f, items.map((it) => it.food)));

    if ((spec.role === "main_protein" || spec.role === "second_protein") && !items.some((it) => it.leftover)) {
      const leftover = leftovers.find((f) => fitting.includes(f));
      if (leftover) {
        const bounds = gramBounds(leftover, spec.role, archetype.mealType, ctx.req.goal);
        items.push({
          food: leftover,
          role: spec.role,
          optional: false,
          bounds,
          grams: startGrams(leftover, spec.role, bounds, ctx.req.goal),
          alternatives: [leftover],
          leftover: true,
        });
        continue;
      }
    }

    // The day's soy is used up: a third soy meal only when nothing else fits.
    // (Each soy food so far sits in its own meal: one meal never holds two.)
    const soyFull =
      dayFoods.filter(isSoy).length >= maxSoyMeals(ctx.req) && !items.some((it) => isSoy(it.food));
    const notSoy = soyFull ? fitting.filter((f) => !isSoy(f)) : fitting;
    const fits = notSoy.length > 0 ? notSoy : fitting;
    if (fits.length === 0) {
      if (spec.optional) continue;
      return null;
    }
    // Foods the user doesn't want are a last resort: only for a required role
    // that nothing else can fill, and only once other meal shapes have failed.
    const wanted = fits.filter((f) => !isAvoided(f, ctx.avoid));
    // Avoid strictly summer-only produce (e.g. mango) during winter when other options exist.
    const seasonal =
      ctx.req.season === "winter"
        ? wanted.filter((f) => !(f.seasons?.length === 1 && f.seasons[0] === "summer"))
        : wanted;
    const pool = seasonal.length > 0 ? seasonal : wanted;
    // Not a food eaten earlier today; and, while any is left, not one built on
    // the same main ingredient either (paneer at lunch, then again at dinner).
    const notEaten = pool.filter((f) => isStaple(f) || !usedToday.has(f.name.toLowerCase()));
    const newIngredient = notEaten.filter((f) => !sharesIngredient(f, dayFoods));
    const freshToday = newIngredient.length > 0 ? newIngredient : notEaten;
    // Nor, while any is left, a dish the week already has twice or had in this slot yesterday.
    const freshThisWeek = freshToday.filter((f) => !weekBlocked(f, ctx, slotIndex));
    const freshSlot = freshThisWeek.length > 0 ? freshThisWeek : freshToday.filter((f) => !weekNeighborBlocked(f, ctx, slotIndex));
    const fresh = freshSlot.length > 0 ? freshSlot : freshToday;
    if (fresh.length === 0 && !allowRepeats) {
      if (spec.optional) continue;
      return null;
    }
    const allowed = fresh.length > 0 ? fresh : wanted;
    if (allowed.length === 0 && spec.optional) continue;
    const meal = items.map((it) => it.food);
    const day = coverageOf(
      [...dayFoods, ...meal],
      kcalOf(ctx.req.targets),
      effectiveFiberPer1000(ctx.req)
    );
    // A food that would take the day near a limit only when nothing else fits,
    // leaving room for the meals still to come. The day's first probiotic food
    // always stays: it meets a hard rule that may have no other way.
    const wide = allowed.length > 0 ? allowed : fits;
    const underLimits = wide.filter((f) => limitShare(f, day, ctx) <= LIMIT_PICK || (!day.probiotic && isProbiotic(f)));
    const safe = underLimits.length > 0 ? underLimits : wide;
    // Within the user's minutes when anything is, keeping time for the roles still to come.
    const keep = budget === undefined ? 0 : minutesToKeep(roles.slice(roleIndex + 1), archetype.mealType, ctx);
    const minutesWith = (f: FoodTemplate) => handsOn([...items, { food: f }], ctx.req);
    const quick = budget === undefined ? safe : safe.filter((f) => minutesWith(f) + keep <= budget * TIME_SLACK);
    const inTier =
      ctx.req.budget === "budget" && ctx.req.dailyBudget !== undefined
        ? quick.filter((f) => f.costTier === "budget")
        : [];
    const candidates = inTier.length > 0 ? inTier : quick.length > 0 ? quick : safe;
    const overTime = (f: FoodTemplate) =>
      budget === undefined ? 0 : (SCORE_WEIGHTS.time * Math.max(0, minutesWith(f) + keep - budget)) / budget;
    const pantry = ctx.pantry;
    const hasPantryMatch = pantry !== undefined && candidates.some((f) => foodMatchesPantry(f.name, pantry));
    const food = pickTopK(
      rng,
      candidates.map((f) => ({
        item: f,
        score: scoreFood(f, spec, ctx, slotIndex, usedToday, meal, day) - overTime(f),
        key: f.name,
      })),
      undefined,
      hasPantryMatch ? 8 : undefined,
    );

    const bounds = gramBounds(food, spec.role, archetype.mealType, ctx.req.goal);
    items.push({
      food,
      role: spec.role,
      // A probiotic food (the fermented side, or kimchi picked as the veg
      // side) is how the day meets a hard rule: the solver may not drop it.
      // The carried protein is the point of a mess meal's plan: the solver keeps it.
      optional: spec.optional === true && !isProbiotic(food) && spec.role !== "carry",
      bounds,
      grams: startGrams(food, spec.role, bounds, ctx.req.goal),
      alternatives,
    });
  }
  return items;
}

/**
 * Tries the slot's archetypes in seeded order until one can be filled:
 * first without repeating a food eaten earlier today, then allowing it when
 * the pools are too small for anything else.
 */
/** Once the day has this share of its fibre target, meals with a side legume get this weight (others 1). */
const LEGUME_FIBER_SHARE = 0.5;
const LEGUME_WEIGHT_WHEN_FULL = 0.25;

function chooseMeal(
  ctx: Context,
  slotIndex: number,
  mealType: MealType,
  usedToday: ReadonlySet<string>,
  rng: Rng
): { archetype: MealArchetype; items: Item[] } | null {
  const archetypes = MEAL_ARCHETYPES.filter(
    (a) => a.mealType === mealType && (!a.diets || a.diets.includes(ctx.req.diet))
  );
  // A day already rich in fibre leans away from a second plate of beans.
  const day = coverageOf(
    ctx.pool.filter((f) => usedToday.has(f.name.toLowerCase())),
    kcalOf(ctx.req.targets),
    effectiveFiberPer1000(ctx.req)
  );
  const fiberFull = day.fiber >= day.fiberTarget * LEGUME_FIBER_SHARE;
  const isAntiCravingSlot = slotIndex === antiCravingSlotIndex(ctx.req);
  const weightOf = (a: MealArchetype) => {
    let w = fiberFull && a.roles.some((r) => r.starchy) ? LEGUME_WEIGHT_WHEN_FULL : 1;
    if (isAntiCravingSlot) {
      // 4 PM Anti-Craving Slot: favor satiating high-protein / high-volume snacks instead of budget penalty.
      if (a.roles.some((r) => r.role === "main_protein" || r.role === "second_protein")) w *= 2.0;
    } else if (
      ctx.req.budget === "budget" &&
      ctx.req.dailyBudget !== undefined &&
      mealType === "snack" &&
      a.roles.some((r) => r.role === "main_protein")
    ) {
      w *= 0.35;
    }
    return w;
  };

  // Strict first: last night's dish at lunch when there is one, and a meal
  // within the user's minutes; then repeats allowed and any length.
  const budget = slotMinutes(ctx.req, mealType, ctx.weekday);
  const wantsLeftover = mealType === "lunch" && (ctx.leftovers?.length ?? 0) > 0;
  const passes = [
    ...(wantsLeftover ? [{ allowRepeats: false, leftover: true, quick: true }] : []),
    { allowRepeats: false, leftover: false, quick: true },
    ...(budget !== undefined ? [{ allowRepeats: true, leftover: false, quick: true }] : []),
    { allowRepeats: true, leftover: false, quick: false },
  ];
  // Nothing within the minutes: the quickest meal there is, not the first.
  let quickest: { archetype: MealArchetype; items: Item[]; minutes: number } | null = null;
  for (const pass of passes) {
    let options = archetypes;
    while (options.length > 0) {
      const archetype = weightedPick(rng, options, options.map(weightOf));
      options = options.filter((a) => a !== archetype);
      const items = fillRoles(archetype, ctx, slotIndex, usedToday, rng, pass.allowRepeats);
      if (!items || (pass.leftover && !items.some((it) => it.leftover))) continue;
      if (budget === undefined) return { archetype, items };
      const minutes = handsOn(items, ctx.req);
      if (minutes <= budget * TIME_SLACK) return { archetype, items };
      if (!pass.quick && (!quickest || minutes < quickest.minutes)) quickest = { archetype, items, minutes };
    }
  }
  return quickest && { archetype: quickest.archetype, items: quickest.items };
}

function chooseDay(ctx: Context, rng: Rng): { meals: DraftMeal[]; missing: MealType[] } {
  const usedToday = new Set<string>();
  const meals: DraftMeal[] = [];
  const missing: MealType[] = [];
  const slots = daySlots(ctx.req.cuisine, ctx.req.mealsPerDay, ctx.req.ramzanMode, ctx.req.skipBreakfast);
  const { spread } = rampedMealProteinSpread(adaptationStateForWeek(ctx.req.adaptationWeek ?? 4));
  slots.forEach(({ mealType, calorieRatio }, slotIndex) => {
    const chosen = chooseMeal(ctx, slotIndex, mealType, usedToday, rng);
    if (!chosen) {
      missing.push(mealType);
      return;
    }
    for (const item of chosen.items) usedToday.add(item.food.name.toLowerCase());
    meals.push({ slotIndex, mealType, ...chosen, target: mealTarget(ctx.req.targets, calorieRatio, slots.length, spread) });
  });
  return { meals, missing };
}

/** Day limits a plan must meet (spec §D2 step 7). */
/**
 * The ranges a day counts as on target: life isn't exact, so every target is
 * a range, not a line. A day inside all of them is a hit; outside one is a
 * miss the engine tries to repair, never a hard limit (time and weekly
 * repeats are ranges too: TIME_SLACK, MAX_WEEK_REPEATS).
 * kcal, carbs and fat: ± share of target; protein: 90-125% of target;
 * budget and oil: up to this share over.
 */
export const TOLERANCE = { kcal: 0.07, proteinFloor: 0.9, proteinCeiling: 1.25, carbs: 0.15, fat: 0.15, budget: 0.1, oil: 0.1, swapCost: 0.15 } as const;
/** How tightly the portion solver aims at the middle of each range: tighter than the range, so rounding stays inside it. */
const AIM = { kcal: 0.05, protein: 0.05, carbs: 0.12, fat: 0.12 } as const;

// --- Protein spread ---------------------------------------------------------------------

/**
 * How evenly protein is spread over the day's meals, from 0 (by calories, like
 * carbs and fat) to 1 (the same in every meal, snacks too). A big protein
 * dose in one sitting brings gas and bloating for many people, and the body
 * builds muscle from protein spread over the day better than from one big
 * dose, so snacks carry more than their calorie share and the main meals less.
 */
const PROTEIN_SPREAD = 0.5;
/** A meal may go this far over its protein share, and never has to stop below PROTEIN_MEAL_FREE_G. */
const PROTEIN_MEAL_SLACK = 1.15;
/** Grams of protein any meal may have before its cap applies (a snack: half). */
const PROTEIN_MEAL_FREE_G = 35;

/**
 * A meal's macro target: its share of the day's calories, with protein spread
 * more evenly (PROTEIN_SPREAD) and carbs making up the difference, so the
 * meal keeps its calories.
 */
function mealTarget(
  day: MacroNutrients,
  calorieRatio: number,
  meals: number,
  proteinSpread = PROTEIN_SPREAD
): MacroNutrients {
  const t = scaleMacros(day, calorieRatio);
  const protein = day.protein * ((1 - proteinSpread) * calorieRatio + proteinSpread / meals);
  // Carbs give way first; if a small meal runs out of them, fat does.
  const carbs = t.carbs - (protein - t.protein);
  const fat = carbs < 0 ? Math.max(0, t.fat + (carbs * 4) / 9) : t.fat;
  return { protein, carbs: Math.max(0, carbs), fat };
}

/** The most protein a meal should have: a little over its share, so the day can't pile it into one plate. */
function mealProteinCap(target: MacroNutrients, mealType: MealType, freeMaxG = PROTEIN_MEAL_FREE_G): number {
  const free = mealType === "snack" ? freeMaxG / 2 : freeMaxG;
  return Math.max(free, target.protein * PROTEIN_MEAL_SLACK);
}

// --- Portion solver ----------------------------------------------------------------------

/**
 * How much each relative error matters. Among the macros protein matters
 * most for every goal; calories matter more still, so when a food list can't
 * reach the protein target the day stays on its calories (a weight goal
 * depends on them) instead of overshooting to chase protein. Each weight is
 * divided by its tolerance squared (TOLERANCE), so being at the edge of the
 * protein floor costs as much as being at the edge of the carb range.
 */
const MACRO_WEIGHTS = { protein: 3, carbs: 1, fat: 1.5, kcal: 8 } as const;
/** Protein only has a floor, so aim a little above target to stay clear of it after rounding. */
const PROTEIN_AIM = 1.03;
/** Each meal's own target, next to the day's (weight 1): keeps meals near their share. */
const MEAL_GROUP_WEIGHT = 0.25;
const SOLVER_SWEEPS = 50;
/** The improvement pass compares many swaps: a rougher solve is enough to rank them. */
const QUICK_SWEEPS = 20;
const REPAIR_STEPS = 20;
const GRAM_STEP = 5;

export type SolverFood = {
  /**
   * Per gram: protein, carbs, fat, kcal, fibre, then each of LIMIT_ROWS (in
   * its unit), which may be left out (no limit rows then).
   */
  perGram: number[];
  min: number;
  max: number;
  /** Optional foods may go to zero, and are then dropped. */
  optional: boolean;
  /** Grams per rounding step: GRAM_STEP, or one piece for foods counted whole (rotis, eggs). */
  step?: number;
};

type SolverGroup = {
  /** Indexes into the food list. */
  members: number[];
  target: MacroNutrients;
  weight: number;
  /** Grams of fibre to stay between; only the day group has one. */
  fiber?: { min: number; max: number };
  /** Amounts of LIMIT_ROWS nutrients to stay under; only the day group has them. */
  limits?: Partial<Record<(typeof LIMIT_ROWS)[number], number>>;
  /** Grams of protein to stay under (a meal's cap, see mealProteinCap). */
  proteinMax?: number;
};

/**
 * Limits the solver keeps portions under, after the five macro and fibre
 * metrics. `visibleFat` isn't a nutrient: it's the cooking oil and ghee in the
 * day (`visibleFatPer100g`).
 */
const LIMIT_ROWS = ["sfa", "sodium", "calcium", "cholesterol", "omega6", "visibleFat"] as const;

/**
 * Fibre is a hard rule and macros aren't: leaving its band costs more than
 * missing the calories by the same share, so an infeasible macro target never
 * pushes fibre out of it.
 */
const FIBER_WEIGHT = (4 * MACRO_WEIGHTS.kcal) / AIM.kcal ** 2;
/** Aim inside the fibre band, so rounding to 5 g doesn't tip the day out of it. */
const FIBER_MARGIN = 0.05;
/** Protein, carbs, fat, kcal, fibre, then LIMIT_ROWS, then the protein cap. */
const METRICS = 5 + LIMIT_ROWS.length + 1;
const PROTEIN_CAP_ROW = METRICS - 1;

/**
 * The least-squares system, stored sparsely: one row per group and metric
 * (protein, carbs, fat, kcal, fibre, LIMIT_ROWS, protein cap), and for each food only
 * the rows it is in (its meal's and the day's). Fibre and limit rows are
 * bands: no error inside them (limits have no floor).
 */
type System = {
  weights: Float64Array;
  /** Per row: how far above 1 its residual may go for free (band rows), else 0. */
  slack: Float64Array;
  band: Uint8Array;
  /** Band rows with no lower edge (limits): any amount under the limit is free. */
  noFloor: Uint8Array;
  /** Per food: the rows it appears in and its coefficient in each. */
  rowsOf: Int32Array[];
  coefsOf: Float64Array[];
};

function buildSystem(foods: SolverFood[], groups: SolverGroup[], tightFat = false): System {
  const W = [
    MACRO_WEIGHTS.protein / AIM.protein ** 2,
    MACRO_WEIGHTS.carbs / AIM.carbs ** 2,
    tightFat ? 3.5 / 0.06 ** 2 : MACRO_WEIGHTS.fat / AIM.fat ** 2,
    MACRO_WEIGHTS.kcal / AIM.kcal ** 2,
  ];
  const n = groups.length * METRICS;
  const weights = new Float64Array(n);
  const slack = new Float64Array(n);
  const band = new Uint8Array(n);
  const noFloor = new Uint8Array(n);
  const rows: number[][] = foods.map(() => []);
  const coefs: number[][] = foods.map(() => []);
  groups.forEach((group, g) => {
    const t = group.target;
    const targets = [t.protein * PROTEIN_AIM, t.carbs, t.fat, t.protein * 4 + t.carbs * 4 + t.fat * 9];
    for (let m = 0; m < METRICS; m++) {
      const r = g * METRICS + m;
      let scale: number;
      if (m < 4) {
        weights[r] = group.weight * W[m];
        // Errors are relative to the target, so weights mean the same at any size.
        scale = Math.max(1, targets[m]);
      } else if (m === 4) {
        if (!group.fiber) continue;
        const low = group.fiber.min * (1 + FIBER_MARGIN);
        const high = group.fiber.max * (1 - FIBER_MARGIN);
        weights[r] = group.weight * FIBER_WEIGHT;
        band[r] = 1;
        scale = Math.max(1, low);
        slack[r] = Math.max(0, high / scale - 1);
      } else if (m === PROTEIN_CAP_ROW) {
        // A meal's protein cap: free anywhere under it, as firm as a limit.
        // Not scaled by the group's weight: a meal group's is small.
        if (group.proteinMax === undefined) continue;
        weights[r] = FIBER_WEIGHT;
        band[r] = 1;
        noFloor[r] = 1;
        scale = Math.max(1, group.proteinMax * (1 - FIBER_MARGIN));
      } else {
        // A limit (saturated fat, sodium, calcium...): free anywhere under it.
        const limit = group.limits?.[LIMIT_ROWS[m - 5]];
        if (limit === undefined) continue;
        weights[r] = group.weight * FIBER_WEIGHT;
        band[r] = 1;
        noFloor[r] = 1;
        scale = Math.max(1, limit * (1 - FIBER_MARGIN));
      }
      for (const i of group.members) {
        rows[i].push(r);
        coefs[i].push((foods[i].perGram[m === PROTEIN_CAP_ROW ? 0 : m] ?? 0) / scale);
      }
    }
  });
  return { weights, slack, band, noFloor, rowsOf: rows.map((r) => Int32Array.from(r)), coefsOf: coefs.map((c) => Float64Array.from(c)) };
}

/** Each row's relative error: sum of coefficient × grams, minus 1. */
function residuals(sys: System, grams: number[]): Float64Array {
  const res = new Float64Array(sys.weights.length).fill(-1);
  for (let i = 0; i < grams.length; i++) {
    const rows = sys.rowsOf[i];
    const coefs = sys.coefsOf[i];
    for (let k = 0; k < rows.length; k++) res[rows[k]] += coefs[k] * grams[i];
  }
  return res;
}

/** The error a row counts: its residual, or for a band row the distance outside the band. */
function errorOf(sys: System, r: number, residual: number): number {
  if (!sys.band[r]) return residual;
  if (residual < 0) return sys.noFloor[r] ? 0 : residual;
  return residual > sys.slack[r] ? residual - sys.slack[r] : 0;
}

function objectiveOf(sys: System, res: Float64Array): number {
  let total = 0;
  for (let r = 0; r < res.length; r++) {
    const e = errorOf(sys, r, res[r]);
    total += sys.weights[r] * e * e;
  }
  return total;
}

/**
 * Finds grams that minimize the weighted squared macro error (and keep fibre
 * in its band) within each food's bounds: projected coordinate descent (fixed
 * sweeps, fixed order), then rounding to 5 g and a few greedy ±5 g repair
 * steps. Returns 0 grams for optional foods it dropped, and the weighted
 * squared error left.
 */
export function solvePortions(
  foods: SolverFood[],
  groups: SolverGroup[],
  start: number[],
  sweeps = SOLVER_SWEEPS,
  tightFat = false
): { grams: number[]; error: number } {
  const sys = buildSystem(foods, groups, tightFat);
  const { weights, rowsOf, coefsOf } = sys;
  const grams = start.map((g, i) => clamp(g, foods[i].optional ? 0 : foods[i].min, foods[i].max));
  let res = residuals(sys, grams);

  const setGram = (i: number, value: number) => {
    const delta = value - grams[i];
    if (delta === 0) return;
    const rows = rowsOf[i];
    const coefs = coefsOf[i];
    for (let k = 0; k < rows.length; k++) res[rows[k]] += coefs[k] * delta;
    grams[i] = value;
  };

  for (let sweep = 0; sweep < sweeps; sweep++) {
    for (let i = 0; i < foods.length; i++) {
      const rows = rowsOf[i];
      const coefs = coefsOf[i];
      let num = 0;
      let den = 0;
      for (let k = 0; k < rows.length; k++) {
        const r = rows[k];
        const a = coefs[k];
        // A band row only pulls while the day is outside it, towards the edge it crossed.
        const e = errorOf(sys, r, res[r]);
        if (sys.band[r] && e === 0) continue;
        num += weights[r] * a * (e - a * grams[i]);
        den += weights[r] * a * a;
      }
      if (den === 0) continue;
      const food = foods[i];
      setGram(i, clamp(-num / den, food.optional ? 0 : food.min, food.max));
    }
  }

  // Optional foods the solver barely wants are dropped; the rest round to
  // 5 g, or to whole pieces.
  for (let i = 0; i < foods.length; i++) {
    const food = foods[i];
    const g = grams[i];
    const step = food.step ?? GRAM_STEP;
    grams[i] = food.optional && g < food.min / 2 ? 0 : clamp(Math.round(g / step) * step, food.min, food.max);
  }
  res = residuals(sys, grams);

  for (let step = 0; step < REPAIR_STEPS; step++) {
    let best = { i: -1, delta: 0, gain: -1e-12 };
    for (let i = 0; i < foods.length; i++) {
      if (grams[i] === 0) continue;
      const rows = rowsOf[i];
      const coefs = coefsOf[i];
      const step = foods[i].step ?? GRAM_STEP;
      for (const delta of [step, -step]) {
        const next = grams[i] + delta;
        if (next < foods[i].min || next > foods[i].max) continue;
        let change = 0;
        for (let k = 0; k < rows.length; k++) {
          const r = rows[k];
          const before = errorOf(sys, r, res[r]);
          const after = errorOf(sys, r, res[r] + coefs[k] * delta);
          change += weights[r] * (after * after - before * before);
        }
        if (change < best.gain) best = { i, delta, gain: change };
      }
    }
    if (best.i < 0) break;
    setGram(best.i, grams[best.i] + best.delta);
  }
  return { grams, error: objectiveOf(sys, res) };
}

const INDIAN_FOODS = new Set<FoodTemplate>(INDIAN_FOOD_DATABASE);

/**
 * Grams in one piece of a food people count (a roti, an egg, a banana), as
 * the app shows it; undefined for foods that are weighed. Indian foods only,
 * for now.
 */
export function pieceGrams(food: FoodTemplate): number | undefined {
  if (!INDIAN_FOODS.has(food)) return undefined;
  const unit = foodUnit(food.name);
  return unit.unit === "piece" || unit.unit === "slice" ? unit.gramsPerUnit : undefined;
}

/**
 * A food's gram bounds as whole pieces, or undefined when no whole number of
 * pieces fits inside them (then it is weighed as before).
 */
function pieceBounds(bounds: [number, number], piece: number): [number, number] | undefined {
  const min = Math.max(piece, Math.ceil(bounds[0] / piece) * piece);
  const max = Math.floor(bounds[1] / piece) * piece;
  return min <= max ? [min, max] : undefined;
}

function toSolverFood(item: Item): SolverFood {
  const m = item.food.macrosPer100g;
  const n = foodNutrients(item.food);
  // "1.5 rotis" isn't a thing anyone makes: counted foods move a piece at a time.
  const pieceSize = pieceGrams(item.food);
  const whole = pieceSize ? pieceBounds(item.bounds, pieceSize) : undefined;
  const piece = whole ? pieceSize : undefined;
  const [min, max] = whole ?? item.bounds;
  return {
    perGram: [
      m.protein / 100,
      m.carbs / 100,
      m.fat / 100,
      kcalPer100(item.food) / 100,
      item.food.profile.fiber / 100,
      ...LIMIT_ROWS.map((k) => (k === "visibleFat" ? visibleFatPer100g(item.food) : n[k]) / 100),
    ],
    min,
    max,
    optional: item.optional,
    ...(piece ? { step: piece } : {}),
  };
}

/**
 * Sizes every item (day target first, each meal's share second) and drops
 * unused optional ones. Returns sized copies; `chosen` is left as it was.
 */
function sizeMeals(
  chosen: DraftMeal[],
  dayTarget: MacroNutrients | null,
  sweeps = SOLVER_SWEEPS,
  targets?: NutrientTargets,
  visibleFatMax?: number,
  fiberPer1000Kcal = FIBER_PER_1000_KCAL,
  adaptationWeek: AdaptationWeek = 4,
  strictRampFiber = true,
  tightFat = false
): { meals: DraftMeal[]; error: number } {
  const meals = chosen.map((m) => ({ ...m, items: m.items.map((it) => ({ ...it })) }));
  const items = meals.flatMap((m) => m.items);
  const foods = items.map(toSolverFood);
  const groups: SolverGroup[] = [];
  const state = adaptationStateForWeek(adaptationWeek);
  const { freeG } = rampedMealProteinSpread(state);
  let offset = 0;
  for (const meal of meals) {
    const members = meal.items.map((_, i) => offset + i);
    offset += meal.items.length;
    groups.push({
      members,
      target: meal.target,
      weight: dayTarget ? MEAL_GROUP_WEIGHT : 1,
      proteinMax: mealProteinCap(meal.target, meal.mealType, freeG),
    });
  }
  if (dayTarget) {
    const kcal = kcalOf(dayTarget);
    groups.push({
      members: items.map((_, i) => i),
      target: dayTarget,
      weight: 1,
      fiber: strictRampFiber
        ? rampedFiberSolverBand(kcal, fiberPer1000Kcal, state)
        : rampedFiberBand(kcal, fiberPer1000Kcal, state),
      limits: {
        sfa: sfaLimit(kcal),
        sodium: FOOD_SODIUM_MAX_MG,
        calcium: targets?.calcium?.max,
        cholesterol: targets?.cholesterol?.max,
        omega6: targets?.omega6?.max,
        visibleFat: visibleFatMax,
      },
    });
  }

  const { grams, error } = solvePortions(
    foods,
    groups,
    items.map((it) => it.grams),
    sweeps,
    tightFat
  );
  items.forEach((it, i) => (it.grams = grams[i] ?? it.grams));

  // For lifestyle-managed plans (e.g. PCOS) where fat has a tighter tolerance,
  // top up low-fat days with existing high-fat foods (nuts/seeds before oil/ghee)
  // without pushing calories past +7% or visible fat past slack.
  if (tightFat && dayTarget) {
    const targetKcal = kcalOf(dayTarget);
    const minFat = dayTarget.fat - 3;
    const maxKcal = targetKcal * (1 + TOLERANCE.kcal);
    const maxOil = visibleFatMax !== undefined ? visibleFatMax * VISIBLE_FAT_SLACK : Infinity;
    const sumFat = () => items.reduce((s, it) => s + (it.food.macrosPer100g.fat * it.grams) / 100, 0);
    const sumKcal = () =>
      items.reduce((s, it) => s + (kcalOf(it.food.macrosPer100g) * it.grams) / 100, 0);
    const sumOil = () =>
      items.reduce((s, it) => s + (visibleFatPer100g(it.food) * it.grams) / 100, 0);

    const candidates = items
      .map((item, idx) => ({ item, max: foods[idx].max, step: foods[idx].step ?? GRAM_STEP }))
      .filter((c) => c.item.grams > 0 && c.item.food.macrosPer100g.fat >= 8)
      .sort(
        (a, b) =>
          Number(b.item.food.macrosPer100g.fat >= 25) - Number(a.item.food.macrosPer100g.fat >= 25) ||
          Number(isOil(a.item.food)) - Number(isOil(b.item.food)) ||
          b.item.food.macrosPer100g.fat - a.item.food.macrosPer100g.fat,
      );

    for (let step = 0; step < 12 && sumFat() < minFat; step++) {
      let bumped = false;
      for (const { item, max, step: inc } of candidates) {
        if (item.grams + inc > max) continue;
        const dKcal = (kcalOf(item.food.macrosPer100g) * inc) / 100;
        const dOil = (visibleFatPer100g(item.food) * inc) / 100;
        if (sumKcal() + dKcal > maxKcal) continue;
        if (sumOil() + dOil > maxOil) continue;
        item.grams += inc;
        bumped = true;
        break;
      }
      if (!bumped) break;
    }
  }

  for (const meal of meals) meal.items = meal.items.filter((it) => it.grams > 0);
  return { meals, error };
}

// --- Fibre and gut health --------------------------------------------------------------

// The fibre band (a hard rule) lives in shared/plans/nutrients.ts, so the app reads the same limits.
export { fiberBand } from "../../../../shared/plans/nutrients";

function baseFiberPer1000(req: Pick<NormalizedMealRequest, "lifestyleConditions">): number {
  return req.lifestyleConditions?.length ? LIFESTYLE_FIBER_PER_1000_KCAL : FIBER_PER_1000_KCAL;
}

function effectiveFiberPer1000(req: Pick<NormalizedMealRequest, "lifestyleConditions" | "adaptationWeek">): number {
  return rampedFiberPer1000Kcal(baseFiberPer1000(req), adaptationStateForWeek(req.adaptationWeek ?? 4));
}

function effectiveFiberBand(
  req: Pick<NormalizedMealRequest, "lifestyleConditions" | "adaptationWeek">,
  kcal: number
): { min: number; max: number } {
  return rampedFiberBand(kcal, baseFiberPer1000(req), adaptationStateForWeek(req.adaptationWeek ?? 4));
}

/** Grams of saturated fat a day at most: 10% of energy (ICMR-NIN 2020). */
const sfaLimit = (kcal: number) => (kcal * 0.1) / 9;

/**
 * Cooking oil and ghee a day, grams: ICMR-NIN's My Plate (2024) has 27 g of
 * fats and oils in a 2,000 kcal day, scaled to the day's calories (20 g at least). Indian
 * plans only: their oil was double that (two tadkas and an oil side), and
 * their dishes' recipes say how much oil they hold.
 */
const VISIBLE_FAT_PER_2000_KCAL = 27;
/** Never under 20 g, the bottom of ICMR-NIN's 20-30 g for adults: a small day's dals and sabzis still need their tadka. */
const VISIBLE_FAT_MIN_G = 20;
export function visibleFatLimit(req: NormalizedMealRequest): number {
  return Math.max(VISIBLE_FAT_MIN_G, (kcalOf(req.targets) * VISIBLE_FAT_PER_2000_KCAL) / 2000);
}

/** Grams of cooking oil or ghee in 100 g of a food: all of a pure fat, else the oil its recipe is cooked in. */
function visibleFatPer100g(food: FoodTemplate): number {
  if (isOil(food)) return food.macrosPer100g.fat;
  return Object.hasOwn(FORTIFIABLE, food.name) ? (FORTIFIABLE[food.name].oil ?? 0) : 0;
}

/** Grams of cooking oil and ghee in a sized day. */
export function dayVisibleFat(meals: readonly { items: readonly Item[] }[]): number {
  return meals.reduce((sum, m) => sum + m.items.reduce((s, it) => s + (visibleFatPer100g(it.food) * it.grams) / 100, 0), 0);
}

// --- Nutrient rules -----------------------------------------------------------------------

const EAA_KEYS = ["histidine", "isoleucine", "leucine", "lysine", "threonine", "tryptophan", "valine"] as const;

/** Limits a day's foods must stay under: fat quality, added sugar, caffeine, and upper intake levels. */
const LIMIT_KEYS: PlanNutrientKey[] = [
  "sodium", "sfa", "trans", "cholesterol", "omega6", "addedSugar", "caffeine",
  "vitD", "calcium", "iron", "zinc", "selenium", "copper", "iodine", "phosphorus",
];

/** A sized day's tracked nutrients. */
function nutrientsOfItems(items: readonly Item[]): PlanNutrients {
  const nutrients = emptyNutrients();
  for (const it of items) addNutrients(nutrients, foodNutrients(it.food), it.grams);
  return nutrients;
}

/**
 * Hard nutrient rules: every essential amino acid reaches its need, nothing
 * passes its limit, and the foods leave room for cooking salt. Vitamins and
 * minerals short of their targets aren't rules (`shortfallOf` steers those):
 * some, like vitamin D, no diet of food alone reaches.
 */
function nutrientRules(n: PlanNutrients, req: NormalizedMealRequest, targets: NutrientTargets): MealViolation[] {
  const out: MealViolation[] = [];
  for (const key of EAA_KEYS) {
    const min = targets[key]?.min;
    if (min !== undefined && n[key] < min) out.push(`${key} ${round2(n[key])} g, at least ${min} g`);
  }
  const paired = pairedAminoTargets({ ...req.person, kcal: kcalOf(req.targets) });
  if (n.methionine + n.cystine < paired.sulfur) out.push(`methionine + cystine ${round2(n.methionine + n.cystine)} g, at least ${paired.sulfur} g`);
  if (n.phenylalanine + n.tyrosine < paired.aromatic) {
    out.push(`phenylalanine + tyrosine ${round2(n.phenylalanine + n.tyrosine)} g, at least ${paired.aromatic} g`);
  }
  for (const key of LIMIT_KEYS) {
    if (key === "sodium" || (req.fasting && key === "sfa")) continue;
    const max = targets[key]?.max;
    if (max !== undefined && n[key] > max) out.push(`${PLAN_NUTRIENTS[key].label.toLowerCase()} ${round1(n[key])} ${PLAN_NUTRIENTS[key].unit}, at most ${max}`);
  }
  if (n.sodium > FOOD_SODIUM_MAX_MG) out.push(`sodium ${Math.round(n.sodium)} mg before cooking salt, at most ${FOOD_SODIUM_MAX_MG}`);
  // Omega-6 has a floor too: an essential fatty acid (2.5% of energy, WHO/FAO).
  const n6 = targets.omega6?.min;
  if (!req.fasting && n6 !== undefined && n.omega6 < n6) out.push(`omega-6 ${round1(n.omega6)} g, at least ${n6} g`);
  return out;
}

/** Vitamins, minerals and omega-3 ALA a food plan aims to reach (`shortfallOf`). */
const SHORTFALL_KEYS: PlanNutrientKey[] = [
  "vitA", "vitD", "vitE", "vitK", "vitC", "thiamin", "riboflavin", "niacin", "pantothenic", "b6", "folate", "b12", "choline",
  "calcium", "iron", "magnesium", "phosphorus", "potassium", "zinc", "copper", "manganese", "selenium", "ala",
];

/**
 * How far a day falls short of its vitamin and mineral targets: the sum of
 * each one's missing share (0 when every target is met, 1 per nutrient with
 * none at all). Once the hard rules hold, the plan with less wins.
 */
function shortfallOf(
  n: PlanNutrients,
  targets: NutrientTargets,
  focus = false,
  prebioticMinG = PREBIOTIC_MIN_G,
  skinMicros?: ReadonlySet<PlanNutrientKey>,
): number {
  let total = 0;
  for (const key of SHORTFALL_KEYS) {
    const min = targets[key]?.min;
    if (!min) continue;
    const w = (focus && INDIAN_VEG_FOCUS_MICROS.has(key)) || skinMicros?.has(key) ? FOCUS_MICRO_WEIGHT : 1;
    total += w * Math.max(0, 1 - n[key] / min);
  }
  // The established prebiotics (inulin, FOS, GOS), by the gram.
  total += Math.max(0, 1 - (n.inulin + n.gos) / prebioticMinG);
  // Manganese's upper level (11 mg, IOM) is the most a Western diet was seen
  // to hold, not a harm seen from food (EFSA set none), and soy-heavy vegan
  // days often pass it. So it only decides between days that already meet
  // every rule and macro: steering foods or portions by it cost protein.
  const mn = targets.manganese?.max;
  if (mn) total += Math.max(0, n.manganese / mn - 1);
  return total;
}

// --- Validation ------------------------------------------------------------------------

export type MealViolation = string;

/** The oil limit is a range too: a little past it isn't a miss. */
const VISIBLE_FAT_SLACK = 1 + TOLERANCE.oil;

/**
 * Checks a sized day. `rules` are hard rules (diet, portion bounds,
 * repeats, names, missing meals); `macros` are the day's numeric limits,
 * which a small food list can make impossible to meet.
 */
function validateMeals(
  meals: DraftMeal[],
  req: NormalizedMealRequest,
  missing: MealType[] = []
): { rules: MealViolation[]; macros: MealViolation[]; nutrients: PlanNutrients } {
  const rules: MealViolation[] = missing.map((t) => `no ${t} fits the diet and cuisine`);
  const macros: MealViolation[] = [];
  const totals = sumFoods(meals.flatMap((m) => m.items.map((it) => planFood(it.food, it.grams))));
  const t = req.targets;
  const targetKcal = kcalOf(t);

  const kcalError = (totals.calories - targetKcal) / targetKcal;
  if (Math.abs(kcalError) > TOLERANCE.kcal) macros.push(`day is ${totals.calories} kcal, target ${Math.round(targetKcal)}`);
  if (totals.protein < t.protein * TOLERANCE.proteinFloor || totals.protein > t.protein * TOLERANCE.proteinCeiling) {
    macros.push(`protein ${totals.protein} g, target ${t.protein} g`);
  }
  if (Math.abs(totals.carbs - t.carbs) > t.carbs * TOLERANCE.carbs) macros.push(`carbs ${totals.carbs} g, target ${t.carbs} g`);
  const fatTol = req.lifestyleConditions?.length && req.diet !== "vegan" ? 0.08 : TOLERANCE.fat;
  if (Math.abs(totals.fat - t.fat) > t.fat * fatTol) macros.push(`fat ${totals.fat} g, target ${t.fat} g`);
  // Oil and ghee too: a limit the portions keep under, missed only when nothing else fits.
  const fatMax = visibleFatLimit(req);
  const oil = dayVisibleFat(meals);
  if (oil > fatMax * VISIBLE_FAT_SLACK) macros.push(`oil and ghee ${round1(oil)} g, at most ${round1(fatMax)} g`);
  // The budget is a range like the macros: a little over isn't a miss.
  if (req.dailyBudget !== undefined) {
    const cost = dayCost(meals, req);
    if (cost > req.dailyBudget * (1 + TOLERANCE.budget)) macros.push(`day costs ${round1(cost)}, budget ${round1(req.dailyBudget)}`);
  }

  // Gut health is a hard rule, not a nicety: fibre in its band, and a food
  // with live cultures every day the diet and cuisine have one.
  const items = meals.flatMap((m) => m.items);
  const fiber = items.reduce((sum, it) => sum + (it.food.profile.fiber * it.grams) / 100, 0);
  const band = effectiveFiberBand(req, targetKcal);
  if (!req.fasting && fiber < band.min) rules.push(`fibre ${round1(fiber)} g, at least ${round1(band.min)} g`);
  if (fiber > band.max) rules.push(`fibre ${round1(fiber)} g, at most ${round1(band.max)} g`);
  if (probioticPossible(req) && !items.some((it) => it.food.profile.gut.includes("probiotic"))) {
    rules.push("no probiotic food");
  }
  if (prebioticPossible(req) && !items.some((it) => it.food.profile.gut.includes("prebiotic"))) {
    rules.push("no prebiotic food");
  }
  const nutrients = nutrientsOfItems(items);
  rules.push(...nutrientRules(nutrients, req, nutrientTargetsFor(req)));
  const soy = soyMeals(meals.map((m) => m.items.map((it) => it.food)));
  if (soy > maxSoyMeals(req)) rules.push(`soy at ${String(soy)} meals, at most ${String(maxSoyMeals(req))}`);

  // Every main meal tastes and eats of more than one thing.
  for (const meal of meals) {
    if (meal.mealType === "snack" || meal.items.length < 2) continue;
    if (new Set(meal.items.flatMap((it) => it.food.profile.flavors)).size < 2) rules.push(`${meal.mealType} has under 2 tastes`);
    if (new Set(meal.items.flatMap((it) => it.food.profile.textures)).size < 2) rules.push(`${meal.mealType} has under 2 textures`);
  }

  // A food may repeat only when the role had nothing else left: every
  // alternative is already on today's plan.
  const onPlan = new Set(meals.flatMap((m) => m.items.map((it) => it.food)));
  const seen = new Set<FoodTemplate>();
  for (const meal of meals) {
    for (const it of meal.items) {
      if (!isFoodAllowed(it.food, req.diet, req.allergies)) rules.push(`${it.food.name} breaks the diet or allergies`);
      if (it.grams < it.bounds[0] || it.grams > it.bounds[1]) {
        rules.push(`${it.food.name} is ${it.grams} g (${it.bounds[0]}-${it.bounds[1]})`);
      }
      if (seen.has(it.food) && !isStaple(it.food) && it.alternatives.some((alt) => !onPlan.has(alt))) {
        rules.push(`${it.food.name} repeats`);
      }
      seen.add(it.food);
    }
    if (mealName(meal).includes("{")) rules.push(`${meal.mealType} name names a food it doesn't have`);
  }
  return { rules, macros, nutrients };
}

const probioticCache = new Map<string, boolean>();
const prebioticCache = new Map<string, boolean>();

function cooksCacheKey(req: NormalizedMealRequest): string {
  if (!req.cooks) return "";
  return Object.entries(req.cooks)
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([k, v]) => `${k}=${v}`)
    .join(",");
}

/** Whether the day can have a food with prebiotic fibre (legumes, oats, onions) in any of its meals. */
function prebioticPossible(req: NormalizedMealRequest): boolean {
  if (req.fasting) return false;
  const key = `${req.cuisine}|${req.diet}|${req.allergies.join(",")}|${req.mealsPerDay}${req.skipBreakfast ? "-nobf" : ""}|${req.kitchen?.join(",") ?? ""}|${cooksCacheKey(req)}|${req.diningOut ? "diningOut" : ""}`;
  let possible = prebioticCache.get(key);
  if (possible === undefined) {
    const mealTypes = daySlots(req.cuisine, req.mealsPerDay, req.ramzanMode, req.skipBreakfast).map((s) => s.mealType);
    possible = poolFor(req).some(
      (f) =>
        f.profile.gut.includes("prebiotic") &&
        mealTypes.some((m) => f.meals.includes(m) && canUseInSlot(f, req, m)),
    );
    prebioticCache.set(key, possible);
  }
  return possible;
}

/**
 * Whether the day can have a probiotic food: the diet, allergies and cuisine
 * allow one that a meal of the day can hold (a fermented side or a dairy
 * main). Jain with a dairy allergy, for one, has none.
 */
export function probioticPossible(req: NormalizedMealRequest): boolean {
  const key = `${req.cuisine}|${req.diet}|${req.allergies.join(",")}|${req.mealsPerDay}${req.skipBreakfast ? "-nobf" : ""}|${req.fasting ? "fasting" : ""}|${req.kitchen?.join(",") ?? ""}|${cooksCacheKey(req)}|${req.diningOut ? "diningOut" : ""}`;
  let possible = probioticCache.get(key);
  if (possible === undefined) {
    const mealTypes = daySlots(req.cuisine, req.mealsPerDay, req.ramzanMode, req.skipBreakfast).map((s) => s.mealType);
    possible = poolFor(req).some(
      (f) =>
        f.profile.gut.includes("probiotic") &&
        (f.category === "veg" || f.category === "dairy") &&
        mealTypes.some((m) => f.meals.includes(m) && canUseInSlot(f, req, m)),
    );
    probioticCache.set(key, possible);
  }
  return possible;
}

// --- Plan building ---------------------------------------------------------------------

type DayResult = {
  /** Foods as chosen, before sizing (optional foods still in). */
  chosen: DraftMeal[];
  /** Sized meals: what the plan shows. */
  meals: DraftMeal[];
  missing: MealType[];
  /** Hard-rule breaks, then macro misses. */
  violations: MealViolation[];
  ruleBreaks: number;
  error: number;
  /** Vitamin and mineral shortfall (`shortfallOf`). */
  shortfall: number;
  /** How much the day costs past its budget's range (0 inside it, or with no budget). */
  overBudget: number;
  /** Macro misses, not counting the budget: protein and calories come before cost. */
  macroMisses: number;
  /** Grams of fibre above the Week 1–3 gentle adaptation ceiling (0 in Week 4). */
  rampFiberExcess: number;
};

function evaluate(chosen: DraftMeal[], missing: MealType[], req: NormalizedMealRequest, sweeps = SOLVER_SWEEPS): DayResult {
  const week = req.adaptationWeek ?? 4;
  const state = adaptationStateForWeek(week);
  const targets = nutrientTargetsFor(req);
  const visibleFatMax = visibleFatLimit(req);
  const fiberPer1000 = baseFiberPer1000(req);
  const rampMax = state.isRamping ? rampedFiberSolverBand(kcalOf(req.targets), fiberPer1000, state).max : Infinity;
  const tightFat = Boolean(req.lifestyleConditions?.length && req.diet !== "vegan");
  const score = (strictRampFiber: boolean): DayResult => {
    const { meals, error } = sizeMeals(chosen, req.targets, sweeps, targets, visibleFatMax, fiberPer1000, week, strictRampFiber, tightFat);
    const { rules, macros, nutrients } = validateMeals(meals, req, missing);
    const fiber = meals.reduce((s, m) => s + m.items.reduce((ms, it) => ms + (it.food.profile.fiber * it.grams) / 100, 0), 0);
    return {
      chosen,
      meals,
      missing,
      violations: [...rules, ...macros],
      ruleBreaks: rules.length,
      error,
      shortfall: shortfallOf(nutrients, targets, hasMicroFocus(req), rampedPrebioticMinG(PREBIOTIC_MIN_G, state), skinFocusMicroKeys(req)),
      overBudget: req.dailyBudget === undefined ? 0 : Math.max(0, dayCost(meals, req) - req.dailyBudget * (1 + TOLERANCE.budget)),
      macroMisses: macros.filter((v) => !v.startsWith("day costs ")).length,
      rampFiberExcess: state.isRamping ? Math.max(0, fiber - rampMax) : 0,
    };
  };
  const tight = score(true);
  // Weeks 1–3 try a tighter fibre ceiling first to ease digestion; if that
  // pushes calories or macros outside tolerance, fall back to the full
  // validation fibre band so the day still hits its macro targets.
  if (week < 4 && tight.macroMisses > 0) {
    const relaxed = score(false);
    if (isBetter(relaxed, tight)) return relaxed;
  }
  return tight;
}

/**
 * 1 for a food of the user's part of India, -1 for one only of other parts,
 * 0 otherwise. A food that is everyday nowhere in India (empty `regions`,
 * like brown rice) is -1 for everyone, so roti and white rice come first.
 */
function regionFit(food: FoodTemplate, region: IndianRegion | undefined): number {
  if (food.regions?.length === 0) return -1;
  if (!region || !food.regions) return 0;
  return food.regions.includes(region) ? 1 : -1;
}

/** Costs over budget closer than this (in the food list's currency) are a tie. */
const BUDGET_TIE = 0.1;

/** Shortfalls closer than this are a tie (so a solver's rounding doesn't decide). */
const SHORTFALL_TIE = 0.01;

/** Excess fibre above the ramp ceiling closer than this (g) is a tie. */
const RAMP_FIBER_TIE = 1;

/**
 * Fewer rule breaks first (a rule beats any macro), then fewer macro misses,
 * then the smaller cost over budget (protein comes before price), then less
 * fibre over the Week 1–3 gentle adaptation ceiling; between days that meet
 * every limit, more of the vitamin and mineral targets met; then the smaller
 * macro error. (A day still missing its macros is judged on them alone, so
 * the repair starts from the closest.)
 */
const isBetter = (a: DayResult, b: DayResult) =>
  a.ruleBreaks !== b.ruleBreaks
    ? a.ruleBreaks < b.ruleBreaks
    : a.macroMisses !== b.macroMisses
      ? a.macroMisses < b.macroMisses
      : // Then the cheaper day, by how far over budget, so repairs can step towards it.
        Math.abs(a.overBudget - b.overBudget) > BUDGET_TIE
        ? a.overBudget < b.overBudget
        : Math.abs(a.rampFiberExcess - b.rampFiberExcess) > RAMP_FIBER_TIE
          ? a.rampFiberExcess < b.rampFiberExcess
          : a.violations.length === 0 && Math.abs(a.shortfall - b.shortfall) > SHORTFALL_TIE
            ? a.shortfall < b.shortfall
            : a.error < b.error - 1e-12;

/** Swap rounds: for a day breaking a rule or missing a macro, then (once it doesn't) for its vitamins and minerals. */
const IMPROVE_ROUNDS = 4;
const NUTRIENT_ROUNDS = 5;
/** The least shortfall a polishing swap must remove: a sixth of one nutrient's target. */
const POLISH_MIN_GAIN = 0.15;
/** Roles whose food choice moves the day's macros; sides barely do. */
const MACRO_ROLES = new Set<FoodRole>(["main_protein", "second_protein", "carb_base", "fat_add"]);
/** For a broken rule (fibre, sodium, a taste or texture) or the micronutrients, every food may change. */
const ALL_ROLES = new Set<FoodRole>([...MACRO_ROLES, "veg_side", "fruit", "fermented_side", "drink"]);

/**
 * Repair, then polish: tries every allowed alternative for every food (fixed
 * order) and keeps the single swap that helps most, for a few rounds. First
 * for a day that breaks a rule or misses its macros, then, once it doesn't,
 * to bring its vitamins and minerals closer to their targets.
 */
function improveDay(day: DayResult, ctx: Context): DayResult {
  const { req } = ctx;
  let current = day;
  let fixRounds = 0;
  let budgetRounds = 0;
  let nutrientRounds = 0;
  for (;;) {
    const fixing = current.violations.length > 0;
    const budgetOnly = fixing && current.ruleBreaks === 0 && current.macroMisses === 0;
    const done = budgetOnly
      ? budgetRounds++ >= IMPROVE_ROUNDS * 2
      : fixing
        ? fixRounds++ >= IMPROVE_ROUNDS
        : nutrientRounds++ >= NUTRIENT_ROUNDS || current.shortfall < SHORTFALL_TIE;
    if (done) break;
    let best = current;
    const roles = current.ruleBreaks > 0 || current.overBudget > 0 || !fixing ? ALL_ROLES : MACRO_ROLES;
    const probiotics = current.chosen.flatMap((m) => m.items).filter((it) => it.food.profile.gut.includes("probiotic")).length;
    // `allowShared`: whether a swap may bring a second dish of the same main
    // ingredient (soya chunks, then soy nuts).
    const sweep = (allowShared: boolean, allowWeek: boolean) => {
      current.chosen.forEach((meal, mi) => {
      const budget = slotMinutes(req, meal.mealType, ctx.weekday);
      meal.items.forEach((item, ii) => {
        if (!roles.has(item.role) || item.leftover) return;
        // Never swap away the day's only probiotic food.
        const lastProbiotic = probiotics === 1 && item.food.profile.gut.includes("probiotic");
        for (const alt of item.alternatives) {
          // Repairing: the first clean day will do; polishing goes on to the end.
          if (fixing && best.violations.length === 0) return;
          const others = meal.items.filter((_, k) => k !== ii).map((it) => it.food);
          if (alt === item.food || !fitsWith(alt, others)) continue;
          if (lastProbiotic && !alt.profile.gut.includes("probiotic")) continue;
          // Never trade a macro miss for a repeated food: only staples may repeat.
          if (!isStaple(alt) && current.meals.some((m) => m.items.some((other) => other.food === alt))) continue;
          // Nor for a second dish of the same main ingredient (paneer twice),
          // unless a repair finds no other way: the protein list is short.
          if (!allowShared && sharesIngredient(alt, current.meals.filter((_, j) => j !== mi).flatMap((m) => m.items.map((it) => it.food)))) continue;
          // Never past the day's soy meals, not even to repair.
          if (
            isSoy(alt) &&
            soyMeals(current.meals.map((m, j) => (j === mi ? [...others, alt] : m.items.map((it) => it.food)))) > maxSoyMeals(req)
          ) continue;
          if (isAvoided(alt, req.avoid ?? [])) continue;
          if (req.season === "winter" && alt.seasons?.length === 1 && alt.seasons[0] === "summer") continue;
          // The week's variety holds unless a repair finds no other way.
          if (!allowWeek && weekBlocked(alt, ctx, meal.slotIndex)) continue;
          // Nor past the user's minutes for the meal, not even to repair.
          if (budget !== undefined) {
            const others = meal.items.filter((_, k) => k !== ii);
            const after = handsOn([...others, { food: alt }], req);
            if (after > budget * TIME_SLACK && after > handsOn(meal.items, req)) continue;
          }
          // On the tightest budget, repair swaps don't reach for premium foods either.
          if (req.budget === "budget" && req.dailyBudget !== undefined && alt.costTier === "premium") continue;
          // Polishing keeps to the user's budget: never a food further from their tier.
          if (!fixing && Math.abs(TIER_RANK[alt.costTier] - TIER_RANK[req.budget]) > Math.abs(TIER_RANK[item.food.costTier] - TIER_RANK[req.budget])) continue;
          // Nor a food from further outside the user's part of India.
          if (!fixing && regionFit(alt, req.region) < regionFit(item.food, req.region)) continue;
          // Nor a food the main day already eats when steering a vegetarian day away from it.
          if (!fixing && !isStaple(alt) && ctx.mainDay?.all.has(alt.name.toLowerCase()) && !ctx.mainDay.all.has(item.food.name.toLowerCase())) continue;
          // Nor a food the user keeps swapping away or skipping when just polishing.
          if (!fixing && foodPreferenceWeight(alt, req.foodPreferences) <= -0.5) continue;
          // Nor swap away a home pantry staple when merely polishing micronutrients.
          if (!fixing && ctx.pantry && foodMatchesPantry(item.food.name, ctx.pantry) && !foodMatchesPantry(alt.name, ctx.pantry)) continue;
          // The fermented side is the day's one probiotic food; don't add another beside it.
          if (alt.profile.gut.includes("probiotic") && current.chosen.some((m) => m.items.some((it) => it.role === "fermented_side"))) continue;
          const bounds = gramBounds(alt, item.role, meal.mealType, req.goal);
          const swapped: Item = {
            ...item,
            food: alt,
            optional: item.optional && !isProbiotic(alt),
            bounds,
            grams: startGrams(alt, item.role, bounds, req.goal),
          };
          const chosen = current.chosen.map((m, j) =>
            j === mi ? { ...m, items: m.items.map((it, k) => (k === ii ? swapped : it)) } : m
          );
          const result = evaluate(chosen, current.missing, req, QUICK_SWEEPS);
          // A repair for the budget alone keeps to the user's part of India
          // unless the swap brings the day within the budget: a budget too
          // small to meet shouldn't also cost them their own food.
          if (budgetOnly && result.overBudget > 0 && regionFit(alt, req.region) < regionFit(item.food, req.region)) continue;
          // Polishing only swaps for a real gain, so plans keep their variety
          // instead of all drifting to the same few nutrient-dense foods.
          if (!fixing && (result.violations.length > 0 || result.shortfall > current.shortfall - POLISH_MIN_GAIN)) continue;
          if (isBetter(result, best)) best = result;
        }
      });
    });
    };
    sweep(false, false);
    if (fixing && best.violations.length > 0) sweep(true, false);
    if (fixing && best.violations.length > 0) sweep(true, true);
    if (best === current) break;
    // Re-solve the winner at full precision before building on it.
    const exact = evaluate(best.chosen, best.missing, req);
    if (!isBetter(exact, current)) break;
    current = exact;
  }
  return current;
}

function poolFor(req: NormalizedMealRequest): FoodTemplate[] {
  const { database } = getFoodDatabaseForCulinary(req.cuisine);
  const { kitchen } = req;
  const bought = hasBoughtSlot(req);
  return database
    .filter(
      (f) =>
        isFoodAllowed(f, req.diet, req.allergies) &&
        (req.diningOut
          ? isDiningOutFood(f, req.diet)
          : kitchen
            ? canCook(f, kitchen) || (bought && isMessFood(f))
            : !f.noStoveOnly || (req.fasting && f.fasting)) &&
        (req.fasting ? f.fasting === true : !f.fastingOnly)
    )
    .sort((a, b) => (a.name < b.name ? -1 : 1));
}

/** Where a day sits in a week plan: the week so far, its weekday, and last night's dishes that keep. */
type DayPlace = Pick<Context, "week" | "weekday" | "leftovers">;

/** Hands-on minutes a day's meals run past the user's limits. */
function minutesOver(day: DayResult, ctx: Context): number {
  let over = 0;
  for (const meal of day.meals) {
    const budget = slotMinutes(ctx.req, meal.mealType, ctx.weekday);
    if (budget !== undefined) over += Math.max(0, handsOn(meal.items, ctx.req) - budget * TIME_SLACK);
  }
  return over;
}

/** Between days as clean as each other, the one that keeps to the user's minutes. */
function betterInTime(a: DayResult, b: DayResult, ctx: Context): boolean {
  if (a.ruleBreaks === b.ruleBreaks && a.violations.length === b.violations.length) {
    const overA = minutesOver(a, ctx);
    const overB = minutesOver(b, ctx);
    if (overA !== overB) return overA < overB;
  }
  return isBetter(a, b);
}

/** The best day over up to MAX_ATTEMPTS sub-seeds: fewest violations, then smallest macro error. */
function bestDay(req: NormalizedMealRequest, place: DayPlace = {}): DayResult {
  let mainDay: Context["mainDay"];
  if (req.mainDiet) {
    const main = bestDay({ ...req, diet: req.mainDiet, mainDiet: undefined });
    const bySlot: (Set<string> | undefined)[] = [];
    for (const meal of main.meals) bySlot[meal.slotIndex] = new Set(meal.items.map((it) => it.food.name.toLowerCase()));
    mainDay = { bySlot, all: new Set(bySlot.flatMap((s) => (s ? [...s] : []))) };
  }
  const ctx: Context = {
    req,
    pool: poolFor(req),
    avoid: req.avoid ?? [],
    mainDay,
    targets: nutrientTargetsFor(req),
    ...(req.pantry ? { pantry: new Set(req.pantry) } : {}),
    ...place,
  };
  const dayKey = place.weekday === undefined ? "" : `:day${place.weekday}`;

  let best: DayResult | null = null;
  // A day still breaking a hard rule (no meal shape held a probiotic food, say) gets more seeds.
  // A fasting day draws from a smaller food pool, so macro misses also retry.
  const needsMoreAttempts = () =>
    (best?.ruleBreaks ?? 0) > 0 ||
    (best?.overBudget ?? 0) > 0 ||
    (req.fasting === true && (best?.macroMisses ?? 0) > 0);
  for (let attempt = 0; attempt < MAX_ATTEMPTS || (needsMoreAttempts() && attempt < MAX_ATTEMPTS * 2); attempt++) {
    const rng = mulberry32(hash32(`${stableStringify(req)}:${SEED_VERSION}${dayKey}:${attempt}`));
    const { meals, missing } = chooseDay(ctx, rng);
    const result = evaluate(meals, missing, req);
    if (!best || betterInTime(result, best, ctx)) best = result;
  }
  if (!best) throw new Error("bestDay: no attempt ran");
  return improveDay(best, ctx);
}

/** Weekdays in planning order, Monday first (0 = Sunday). */
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;
/** Lunches that can be last night's dinner: Tuesday to Friday, the tiffin days. */
const LEFTOVER_LUNCHES = new Set([2, 3, 4, 5]);
/** Roles whose dish can be cooked extra at dinner and eaten again at lunch. */
const LEFTOVER_ROLES = new Set<FoodRole>(["main_protein", "second_protein"]);

/**
 * Moves up to 150 kcal a day from Mon-Fri to Saturday, out of carbs and fat
 * (protein stays). No weekday goes under the calorie floor, and Saturday gets
 * only what the weekdays gave up. The same rule sets the app's daily target.
 */
export function applyWeekendBankingTargets(
  base: MacroNutrients,
  weekday: number,
  sex: "male" | "female" = "female"
): MacroNutrients {
  const baseKcal = Math.max(1, kcalOf(base));
  const nonProteinBase = base.carbs * 4 + base.fat * 9;
  const shift = Math.min(weekdayHoldKcal(baseKcal, calorieFloor(sex)), Math.round(nonProteinBase * 0.25));
  if (shift <= 0) return base;
  if (weekday >= 1 && weekday <= 5) {
    const carbShare = (base.carbs * 4) / nonProteinBase;
    const minFat = Math.ceil(((baseKcal - shift) * 0.2) / 9);
    const fat = Math.max(minFat, Math.round(base.fat - (shift * (1 - carbShare)) / 9));
    const fatDeltaKcal = (base.fat - fat) * 9;
    const carbs = Math.max(0, Math.ceil(base.carbs - Math.max(0, shift - fatDeltaKcal) / 4));
    return { protein: base.protein, carbs, fat };
  }
  if (weekday === 6) {
    const bonus = shift * 5;
    const carbKcal = Math.round(bonus * 0.65);
    const fatKcal = bonus - carbKcal;
    return {
      protein: base.protein,
      carbs: Math.round(base.carbs + carbKcal / 4),
      fat: Math.round(base.fat + fatKcal / 9),
    };
  }
  return base;
}

/** A planned week: one sized day per weekday (index 0 = Sunday). */
type WeekResult = {
  days: DayResult[];
  diets: DietaryPreference[];
  uniqueIngredientCount: number;
};

/**
 * Plans seven days in turn, Monday to Sunday. Each day sees the
 * dishes already planned: a dish at most MAX_WEEK_REPEATS days, never in the
 * same slot two days running, and dishes on ingredients the week already
 * buys get a nudge. Days the profile keeps meat-free are vegetarian. On
 * weekdays, lunch can be last night's dinner reheated.
 */
function planWeek(req: NormalizedMealRequest): WeekResult {
  const days: DayResult[] = [];
  const diets: DietaryPreference[] = [];
  const counts = new Map<string, number>();
  const ingredients = new Set<string>();
  const weeklyNutrients = emptyNutrients();
  const baseNutrientTargets = nutrientTargetsFor(req);
  const slotNames = (day: DayResult | undefined) => {
    const bySlot: Set<string>[] = [];
    for (const meal of day?.meals ?? []) bySlot[meal.slotIndex] = new Set(meal.items.map((it) => it.food.name.toLowerCase()));
    return bySlot;
  };

  for (let idx = 0; idx < WEEK_ORDER.length; idx++) {
    const weekday = WEEK_ORDER[idx];
    const bankedTargets = req.weekendBanking
      ? applyWeekendBankingTargets(req.targets, weekday, req.person?.sex)
      : req.targets;
    const dayReqBase: NormalizedMealRequest =
      bankedTargets === req.targets ? req : { ...req, targets: bankedTargets };
    const dayReq: NormalizedMealRequest =
      req.meatDays && !req.meatDays.includes(weekday)
        ? { ...dayReqBase, diet: "vegetarian", meatDays: undefined }
        : dayReqBase;
    const before = slotNames(days[(weekday + 6) % 7]);
    const after = slotNames(days[(weekday + 1) % 7]);
    const neighbors = Array.from({ length: Math.max(before.length, after.length) }, (_, i) => new Set([...(before[i] ?? []), ...(after[i] ?? [])]));

    const lastNight = days[(weekday + 6) % 7]?.meals.find((m) => m.mealType === "dinner");
    const leftovers =
      req.leftovers && LEFTOVER_LUNCHES.has(weekday) && lastNight && !isBought(cookOf(req, "dinner"))
        ? lastNight.items.filter((it) => LEFTOVER_ROLES.has(it.role) && !it.leftover && cookSpec(it.food).keepsDays >= 1).map((it) => it.food)
        : undefined;

    // 7-day rolling >= 90% micronutrient RDA feedback for the tail of the week.
    let shortfallMicros: Set<PlanNutrientKey> | undefined;
    if (idx >= 3) {
      shortfallMicros = new Set<PlanNutrientKey>();
      for (const key of MICRO_KEYS) {
        const min = baseNutrientTargets[key]?.min;
        if (min && weeklyNutrients[key] < min * idx * 0.9) shortfallMicros.add(key);
      }
      if (shortfallMicros.size === 0) shortfallMicros = undefined;
    }

    const day = bestDay(dayReq, {
      week: { counts, neighbors, ingredients, ...(shortfallMicros ? { shortfallMicros } : {}) },
      weekday,
      ...(leftovers?.length ? { leftovers } : {}),
    });
    days[weekday] = day;
    diets[weekday] = dayReq.diet;
    for (const item of day.meals.flatMap((m) => m.items)) {
      addNutrients(weeklyNutrients, foodNutrients(item.food), item.grams);
      if (item.leftover || repeatsFreely(item.food)) continue;
      const name = item.food.name.toLowerCase();
      counts.set(name, (counts.get(name) ?? 0) + 1);
      for (const k of mainIngredients(item.food)) ingredients.add(k);
    }
  }
  return { days, diets, uniqueIngredientCount: ingredients.size };
}

/** The sized day behind a plan, with each food's archetype role: for tests and reports. */
export function planMealDay(request: MealPlanRequest): { meals: DraftMeal[]; violations: MealViolation[] } {
  const { meals, violations } = bestDay(normalizeMealRequest(request));
  return { meals, violations };
}

type MealEngineResult = { plan: DietPlan; violations: MealViolation[] };

/** A plan inside the budget's range is close enough not to warn about. */
const OVER_BUDGET_SHOWN = 1 + TOLERANCE.budget;

export function generateRulesMealPlan(request: MealPlanRequest, deps: EngineDeps): MealEngineResult {
  const req = normalizeMealRequest(request, deps.now());
  let weekResult: WeekResult | undefined;
  const week: { day: DayResult; weekday?: number; target: MacroNutrients }[] =
    req.days === 7
      ? (() => {
          weekResult = planWeek(req);
          return weekResult.days.map((day, weekday) => ({
            day,
            weekday,
            target: req.weekendBanking
              ? applyWeekendBankingTargets(req.targets, weekday, req.person?.sex)
              : req.targets,
          }));
        })()
      : [{ day: bestDay(req), target: req.targets }];
  const id = deps.newId();

  let weekCost = 0;
  const days: PlanWeekDay[] = week.map(({ day, weekday, target }) => {
    const meals = day.meals.map((draft) => {
      const { meal, cost } = toPlanMeal(draft, request.locale, deps, req, weekday);
      weekCost += cost;
      return meal;
    });
    const totals = sumFoods(meals.flatMap((m) => m.foods));
    const veg = weekday !== undefined && req.meatDays !== undefined && !req.meatDays.includes(weekday);
    return {
      meals,
      totalCalories: totals.calories,
      totalMacros: { protein: totals.protein, fat: totals.fat, carbs: totals.carbs },
      nutrition: dayNutrition(
        day.meals,
        nutrientTargetsFor(req),
        kcalOf(target),
        baseFiberPer1000(req),
        req.adaptationWeek
      ),
      ...(veg ? { veg: true as const } : {}),
    };
  });
  if (days.length === 7) addCookExtra(days);
  const violations = [...new Set(week.flatMap(({ day }) => day.violations))];
  const dailyCost = weekCost / days.length;

  const monthlyBudget = request.monthlyBudget;
  const tierLabel = BUDGET_LABEL[req.budget];
  // The budget couldn't buy the day's protein and calories: say so, with what
  // the plan costs, instead of a header that reads as if it fits.
  const budget = req.dailyBudget;
  const overBudget =
    budget !== undefined && dailyCost > budget * OVER_BUDGET_SHOWN
      ? { dailyCost: Math.round(dailyCost), dailyBudget: Math.round(budget) }
      : undefined;

  return {
    plan: {
      id,
      createdAt: deps.now(),
      dietaryPreference: request.dietaryPreference,
      culinaryPreference: req.cuisine,
      allergies: request.allergies,
      monthlyBudget,
      goal: req.goal,
      targetMacros: request.targetMacros ?? req.targets,
      stepFloor: req.stepFloor,
      ...(req.weekendBanking ? { weekendBankingApplied: true } : {}),
      ...(weekResult ? { uniqueIngredientCount: weekResult.uniqueIngredientCount } : {}),
      ...(req.adaptationWeek !== undefined && req.adaptationWeek < 4 ? { adaptationWeek: req.adaptationWeek } : {}),
      days,
      notes: planNotes(req, formatCurrency(dailyCost, request.locale)),
      budgetAnalysis: {
        estimatedMonthlyTotal: `~${formatCurrency(Math.round(dailyCost * 30), request.locale)} / mo`,
        budgetTier: monthlyBudget in BUDGET_NAMES ? tierLabel : monthlyBudget,
        ...(overBudget ? { overBudget } : {}),
        costSavingTips: [
          `Emphasize regional ${CULINARY_LABEL[req.cuisine]} staples for the most nutrition for your money.`,
          "Buy whole grains and dried legumes in bulk for 30-40% savings per serving.",
          req.leftovers
            ? "Cook dinner's dal or sabzi once and pack the rest for the next day's lunch."
            : "Prep ingredients in batches twice weekly to eliminate unnecessary food waste.",
          req.budget === "budget"
            ? "Incorporate seasonal vegetables and local market produce to minimize costs."
            : "Freeze extra portions immediately to preserve optimal freshness and vitamins.",
        ],
      },
      generator: { engine: "rules", version: MEAL_ENGINE_VERSION, variant: req.variant },
    },
    violations,
  };
}

/**
 * Marks each dinner whose dish comes back at the next day's lunch with how
 * much more of it to cook. `days` is a week, by weekday.
 */
function addCookExtra(days: PlanWeekDay[]): void {
  days.forEach((day, weekday) => {
    const lunch = day.meals.find((m) => m.mealType === "lunch");
    const extra = (lunch?.foods ?? []).filter((f) => f.leftover).map((f) => ({ name: f.name, grams: f.grams }));
    if (extra.length === 0) return;
    const dinner = days[(weekday + 6) % 7].meals.find((m) => m.mealType === "dinner");
    if (dinner) dinner.cookExtra = extra;
  });
}

/**
 * Fast pre-solve lower-bound feasibility check comparing `protein_g`, diet,
 * exclusions, kitchen appliances, city tier, and `dailyBudget`.
 */
export function checkMealPlanFeasibility(request: MealPlanRequest): MealFeasibilityResult {
  const req = normalizeMealRequest(request);
  const targetProteinG = Math.round(req.targets.protein);
  const dailyBudget = req.dailyBudget === undefined ? undefined : Math.round(req.dailyBudget);
  const avoid = req.avoid ?? [];
  const pool = poolFor(req).filter((f) => !isAvoided(f, avoid) && f.macrosPer100g.protein >= 2);
  // Estimate affordable baseline non-protein carbs/veggies per day.
  const baseCarbVegCost = Math.round(28 * (req.cityTier === "tier1" ? CITY_TIER_MULTIPLIER.tier1 : 1));

  const rankedSources = pool
    .map((food) => {
      const cost100 = effectiveCostPer100g(food, req);
      const prot100 = food.macrosPer100g.protein;
      const maxG = food.maxGrams ?? (food.category === "dairy" || food.category === "plant_protein" ? 200 : 250);
      const maxProt = (prot100 * maxG) / 100;
      return {
        food,
        costPerGProtein: cost100 / Math.max(0.1, prot100),
        maxProt,
      };
    })
    .sort((a, b) => a.costPerGProtein - b.costPerGProtein);

  let remProt = targetProteinG;
  let minProtCost = 0;
  for (const src of rankedSources) {
    if (remProt <= 0) break;
    const take = Math.min(remProt, src.maxProt);
    minProtCost += take * src.costPerGProtein;
    remProt -= take;
  }
  const minimumDailyBudget = Math.ceil(baseCarbVegCost + minProtCost);

  let achievableProteinAtBudgetG = targetProteinG;
  if (dailyBudget !== undefined) {
    let budgetLeft = Math.max(0, dailyBudget - baseCarbVegCost * 0.7);
    let achieved = 0;
    for (const src of rankedSources) {
      if (budgetLeft <= 0) break;
      const affordableG = src.costPerGProtein > 0 ? budgetLeft / src.costPerGProtein : src.maxProt;
      const take = Math.min(src.maxProt, affordableG);
      achieved += take;
      budgetLeft -= take * src.costPerGProtein;
    }
    achievableProteinAtBudgetG = Math.max(25, Math.min(targetProteinG, Math.round(achieved)));
  }

  const feasible =
    remProt <= 5 &&
    (dailyBudget === undefined || minimumDailyBudget <= dailyBudget * (1 + TOLERANCE.budget));

  if (feasible) {
    return {
      feasible: true,
      targetProteinG,
      achievableProteinAtBudgetG,
      minimumDailyBudget,
      ...(dailyBudget !== undefined ? { dailyBudget } : {}),
      suggestedActions: [],
    };
  }

  const symbol = request.locale.currencySymbol;
  const reason =
    dailyBudget !== undefined && minimumDailyBudget > dailyBudget
      ? `Minimum daily budget for ${targetProteinG}g protein on these exclusions is ~${symbol}${minimumDailyBudget}/day — or lower protein to ${achievableProteinAtBudgetG}g to stay under ${symbol}${dailyBudget}/day.`
      : `Only ~${targetProteinG - Math.round(remProt)}g protein fits with your current dietary restrictions.`;

  return {
    feasible: false,
    targetProteinG,
    achievableProteinAtBudgetG,
    minimumDailyBudget,
    ...(dailyBudget !== undefined ? { dailyBudget } : {}),
    reason,
    suggestedActions: [
      { action: "raise_budget", value: minimumDailyBudget },
      { action: "lower_protein", value: achievableProteinAtBudgetG },
      ...(avoid.length > 0 ? [{ action: "relax_exclusion" as const }] : []),
    ],
  };
}

/**
 * Other meals that could take `meal`'s place: same slot, diet, allergies and
 * budget, categorized into (A) Same Groceries, (B) Different Cuisine/Region, and
 * (C) 5-Min Lazy/No-Cook Backup within +-10% calories.
 */
export function suggestRulesMealSwaps(request: MealSwapRequest, deps: EngineDeps, count = 3): DietPlanMeal[] {
  const { meal } = request;
  const target = meal.totalMacros ?? sumFoods(meal.foods);
  const mealCalories = meal.totalCalories || kcalOf(target);
  if (mealCalories <= 0) return [];

  const req = normalizeMealRequest({ ...request, days: undefined, targetMacros: target, mealsPerDay: request.mealsPerDay }, deps.now());
  const slots = daySlots(req.cuisine, req.mealsPerDay, req.ramzanMode, req.skipBreakfast);
  const slotIndex = Math.min(Math.max(0, request.slotIndex), slots.length - 1);
  const mealType = meal.mealType ?? slots[slotIndex].mealType;
  const avoid = [...new Set([...(req.avoid ?? []), ...meal.foods.map((f) => f.name.toLowerCase())])].sort();
  const weekday = typeof request.weekday === "number" && request.weekday >= 0 && request.weekday <= 6 ? request.weekday : undefined;
  const dayFoods = new Set((request.dayFoods ?? []).map((name) => name.toLowerCase()));
  const seed = stableStringify({ req, mealType, avoid, ...(dayFoods.size > 0 ? { day: [...dayFoods].sort() } : {}) });
  const kcalWindow = mealCalories * TOLERANCE.kcal;
  const dbByName = new Map(getFoodDatabaseForCulinary(req.cuisine).database.map((f) => [f.name.toLowerCase(), f]));
  const origCost = meal.foods.reduce((sum, f) => {
    const tpl = dbByName.get(f.name.toLowerCase());
    return sum + (tpl ? (f.grams / 100) * effectiveCostPer100g(tpl, req) : 0);
  }, 0);
  const costWindow = origCost > 0 ? origCost * TOLERANCE.swapCost : 0;
  const seen = new Set<string>([signature(meal.foods.map((f) => f.name))]);
  const origTemplates = meal.foods.flatMap((f) => {
    const tpl = dbByName.get(f.name.toLowerCase());
    return tpl ? [{ food: tpl }] : [];
  });
  const origActive = origTemplates.length > 0 ? handsOn(origTemplates, req) : undefined;

  const tryCategory = (
    catReq: NormalizedMealRequest,
    category: NonNullable<DietPlanMeal["swapCategory"]>,
    predicate?: (items: Item[]) => boolean,
    enforceCost = true,
    accept?: (draft: { items: Item[]; cost: number; protein: number; active: number }) => boolean,
    opts: { variants?: number; target?: typeof target } = {},
  ): DietPlanMeal | undefined => {
    const ctx: Context = { req: catReq, pool: poolFor(catReq), avoid, targets: nutrientTargetsFor(catReq), weekday };
    const sizeTo = opts.target ?? target;
    for (let variant = 1; variant <= (opts.variants ?? MAX_SWAP_VARIANTS); variant++) {
      const rng = mulberry32(hash32(`${seed}:${SEED_VERSION}:swap:${category}:${variant}`));
      const chosen = chooseMeal(ctx, slotIndex, mealType, dayFoods, rng);
      if (!chosen) continue;
      if (predicate && !predicate(chosen.items)) continue;
      const draft = sizeMeals([{ slotIndex, mealType, ...chosen, target: sizeTo }], null, SOLVER_SWEEPS, undefined, undefined, FIBER_PER_1000_KCAL, catReq.adaptationWeek).meals.at(0);
      if (!draft) continue;
      const draftTotals = sumFoods(draft.items.map((it) => planFood(it.food, it.grams)));
      const calories = draftTotals.calories;
      if (Math.abs(calories - mealCalories) > kcalWindow) continue;
      const swapCost = draft.items.reduce((s, it) => s + (it.grams / 100) * effectiveCostPer100g(it.food, catReq), 0);
      if (enforceCost && costWindow > 0 && Math.abs(swapCost - origCost) > costWindow) continue;
      if (accept && !accept({ items: draft.items, cost: swapCost, protein: draftTotals.protein, active: handsOn(draft.items, catReq) })) continue;
      const budget = slotMinutes(catReq, mealType, weekday);
      if (category !== "lazy_backup" && budget !== undefined && handsOn(draft.items, catReq) > budget * TIME_SLACK) continue;
      const key = signature(draft.items.map((it) => it.food.name));
      if (seen.has(key)) continue;
      seen.add(key);
      return {
        ...toPlanMeal(draft, request.locale, deps, catReq, weekday).meal,
        swapCategory: category,
      };
    }
    return undefined;
  };

  const alternatives: DietPlanMeal[] = [];

  // A filter chip was picked: every alternative must meet it, so fill the list
  // from that one rule and skip the mixed categories below.
  if (request.preference) {
    const rule = swapPreferenceRule(request.preference, req, { origCost, origActive, protein: target.protein });
    const ruleTarget = rule.proteinBoost > 0
      ? { ...target, protein: target.protein + rule.proteinBoost, carbs: Math.max(0, target.carbs - rule.proteinBoost) }
      : target;
    const names = new Set([meal.name.toLowerCase()]);
    // Each call skips meals already offered; a repeat name with other portions is skipped too.
    for (let tries = 0; tries < count * 2 && alternatives.length < count; tries++) {
      const found = tryCategory(rule.req, rule.category, undefined, false, rule.accept, { variants: PREFERENCE_SWAP_VARIANTS, target: ruleTarget });
      if (!found) break;
      if (names.has(found.name.toLowerCase())) continue;
      names.add(found.name.toLowerCase());
      alternatives.push(found);
    }
    return alternatives;
  }

  // (A) Same Groceries
  const sameGroceries = tryCategory(req, "same_groceries", undefined, true) ?? tryCategory(req, "same_groceries", undefined, false);
  if (sameGroceries) alternatives.push(sameGroceries);

  // (B) Different Cuisine / Regional style (alternate Indian region or broad pool keeping allowed foods)
  if (alternatives.length < count) {
    const altRegion = req.region
      ? INDIAN_REGIONS.find((r) => r !== req.region)
      : undefined;
    const diffReq: NormalizedMealRequest = { ...req, region: altRegion };
    const diffCuisine =
      tryCategory(diffReq, "different_cuisine", undefined, true) ??
      tryCategory(diffReq, "different_cuisine", undefined, false);
    if (diffCuisine) alternatives.push(diffCuisine);
  }

  // (C) 5-Min Lazy / No-Cook Backup
  if (alternatives.length < count) {
    const lazyReq: NormalizedMealRequest = {
      ...req,
      time: { weekday: 10, weekend: 10 },
    };
    const lazy =
      tryCategory(lazyReq, "lazy_backup", (items) => handsOn(items, lazyReq) <= 10, true) ??
      tryCategory(lazyReq, "lazy_backup", (items) => handsOn(items, lazyReq) <= 10, false);
    if (lazy) alternatives.push(lazy);
  }

  // Fill any remaining slots cleanly up to `count`
  const fallbackCtx: Context = { req, pool: poolFor(req), avoid, targets: nutrientTargetsFor(req), weekday };
  for (let variant = 1; variant <= MAX_SWAP_VARIANTS && alternatives.length < count; variant++) {
    const rng = mulberry32(hash32(`${seed}:${SEED_VERSION}:swap:${variant}`));
    const chosen = chooseMeal(fallbackCtx, slotIndex, mealType, dayFoods, rng);
    if (!chosen) continue;
    const draft = sizeMeals([{ slotIndex, mealType, ...chosen, target }], null, SOLVER_SWEEPS, undefined, undefined, FIBER_PER_1000_KCAL, req.adaptationWeek).meals.at(0);
    if (!draft) continue;
    const calories = sumFoods(draft.items.map((it) => planFood(it.food, it.grams))).calories;
    if (Math.abs(calories - mealCalories) > kcalWindow) continue;
    const budget = slotMinutes(req, mealType, weekday);
    if (budget !== undefined && handsOn(draft.items, req) > budget * TIME_SLACK) continue;
    const key = signature(draft.items.map((it) => it.food.name));
    if (seen.has(key)) continue;
    seen.add(key);
    const altMeal = toPlanMeal(draft, request.locale, deps, req, weekday).meal;
    alternatives.push({
      ...altMeal,
      swapCategory: (altMeal.minutes?.active ?? 15) <= 10 ? "lazy_backup" : "same_groceries",
    });
  }
  return alternatives;
}

/** Hands-on minutes a "no cooking" swap may take: assembling and reheating, the same bar as the lazy backup. */
const NO_COOK_MINUTES = 10;
/** A cheaper swap costs at most this share of the original. */
const CHEAPER_SHARE = 0.85;
/** A quicker swap saves at least this many hands-on minutes. */
const QUICKER_SAVES_MIN = 5;
/** Extra protein, in grams, a "more protein" swap must add; it is sized for twice that, carbs giving way. */
const MORE_PROTEIN_G = 5;
/** A filter chip rejects most candidates, so it looks through more of them. */
const PREFERENCE_SWAP_VARIANTS = 40;

/** The request and acceptance test for one swap filter chip. Exported for tests. */
export function swapPreferenceRule(
  preference: NonNullable<MealSwapRequest["preference"]>,
  req: NormalizedMealRequest,
  original: { origCost: number; origActive: number | undefined; protein: number },
): {
  req: NormalizedMealRequest;
  category: NonNullable<DietPlanMeal["swapCategory"]>;
  accept: (draft: { cost: number; protein: number; active: number }) => boolean;
  /** Grams of protein to add to the sizing target, taken from carbs. */
  proteinBoost: number;
} {
  switch (preference) {
    case "no_cook":
      return {
        req: { ...req, time: { weekday: NO_COOK_MINUTES, weekend: NO_COOK_MINUTES } },
        category: "lazy_backup",
        accept: (d) => d.active <= NO_COOK_MINUTES,
        proteinBoost: 0,
      };
    case "quicker": {
      // Unknown original time: anything that counts as a quick meal.
      const limit = original.origActive === undefined ? NO_COOK_MINUTES : Math.max(NO_COOK_MINUTES, original.origActive - QUICKER_SAVES_MIN);
      return {
        req: { ...req, time: { weekday: limit, weekend: limit } },
        category: "lazy_backup",
        accept: (d) => d.active <= limit && (original.origActive === undefined || d.active < original.origActive),
        proteinBoost: 0,
      };
    }
    case "cheaper":
      return {
        req,
        category: "same_groceries",
        accept: (d) => original.origCost <= 0 || d.cost <= original.origCost * CHEAPER_SHARE,
        proteinBoost: 0,
      };
    case "more_protein":
      return {
        req,
        category: "same_groceries",
        accept: (d) => d.protein >= original.protein + MORE_PROTEIN_G,
        proteinBoost: MORE_PROTEIN_G * 2,
      };
  }
}

// --- Output ------------------------------------------------------------------------------

/** What a day's food costs, in the food list's currency. */
function dayCost(meals: readonly { items: readonly Item[] }[], req: NormalizedMealRequest): number {
  return meals.reduce(
    (sum, m) => sum + m.items.reduce((s, it) => s + (it.grams / 100) * effectiveCostPer100g(it.food, req), 0),
    0
  );
}

function mealName(meal: { archetype: MealArchetype; items: Item[] }): string {
  const labels = new Map<string, string>(meal.items.map((it) => [it.role, it.food.label]));
  // "Labneh with Dates & Pomegranate and Pita", not "... Dates & Pomegranate & Pita".
  const template = [...labels.values()].some((l) => l.includes("&"))
    ? meal.archetype.nameTemplate.replace(/ & /g, " and ")
    : meal.archetype.nameTemplate;
  return template.replace(/\{(\w+)\}/g, (token, role: string) => labels.get(role) ?? token);
}

function planFood(food: FoodTemplate, grams: number): DietPlanMealFood {
  const f = grams / 100;
  const m = food.macrosPer100g;
  const macros = { protein: round1(m.protein * f), fat: round1(m.fat * f), carbs: round1(m.carbs * f) };
  return {
    name: food.name,
    grams,
    macros,
    calories: Math.round(kcalOf(macros)),
    aisle: AISLE[food.category],
    fiber: round1(food.profile.fiber * f),
  };
}

const MICRONUTRIENTS: Micronutrient[] = [
  "iron",
  "calcium",
  "potassium",
  "magnesium",
  "zinc",
  "iodine",
  "folate",
  "b12",
  "vitA",
  "vitC",
  "vitD",
  "vitE",
  "vitK",
  "omega3",
];

/** `Micronutrient` tags and the tracked amounts they stand for (omega-3 counts ALA, EPA and DHA). */
const RICH_IN_KEYS: Partial<Record<Micronutrient, PlanNutrientKey[]>> = {
  iron: ["iron"],
  calcium: ["calcium"],
  potassium: ["potassium"],
  magnesium: ["magnesium"],
  zinc: ["zinc"],
  folate: ["folate"],
  b12: ["b12"],
  vitA: ["vitA"],
  vitC: ["vitC"],
  vitD: ["vitD"],
  vitE: ["vitE"],
  vitK: ["vitK"],
};
/** Grams of omega-3 (ALA + EPA + DHA) a day's foods need to count as rich in it. */
const OMEGA3_RICH_GRAMS = 1.6;

/**
 * A sized day's nutrition beyond macros: fibre, gut health, every tracked
 * nutrient with its target, and how complete the day's protein is.
 */
function dayNutrition(
  meals: readonly { items: readonly Item[] }[],
  targets: NutrientTargets,
  targetKcal: number,
  fiberPer1000Kcal = FIBER_PER_1000_KCAL,
  adaptationWeek: AdaptationWeek = 4
): PlanNutrition {
  const items = meals.flatMap((m) => m.items);
  const foods = items.map((it) => planFood(it.food, it.grams));
  const kcal = foods.reduce((sum, f) => sum + (f.calories ?? 0), 0);
  const grams = foods.reduce((sum, f) => sum + f.grams, 0);
  const protein = foods.reduce((sum, f) => sum + f.macros.protein, 0);
  const named = (gut: "probiotic" | "prebiotic") => [
    ...new Set(items.filter((it) => it.food.profile.gut.includes(gut)).map((it) => it.food.label)),
  ];
  const nutrients = emptyNutrients();
  for (const it of items) addNutrients(nutrients, foodNutrients(it.food), it.grams);
  const state = adaptationStateForWeek(adaptationWeek);
  const band = rampedFiberBand(targetKcal, fiberPer1000Kcal, state);
  const prebioticTarget = rampedPrebioticMinG(PREBIOTIC_MIN_G, state);
  const score = aminoAcidScore(nutrients, protein);
  return {
    fiber: round1(foods.reduce((sum, f) => sum + (f.fiber ?? 0), 0)),
    fiberTarget: Math.round(band.min),
    fiberMax: Math.round(band.max),
    ...(state.isRamping ? { prebioticTarget } : {}),
    probiotics: named("probiotic"),
    prebiotics: named("prebiotic"),
    // A day is rich in a nutrient when its foods reach the daily target.
    richIn: MICRONUTRIENTS.filter((m) =>
      m === "omega3"
        ? nutrients.ala + nutrients.epa + nutrients.dha >= OMEGA3_RICH_GRAMS
        : (RICH_IN_KEYS[m] ?? []).some((k) => targets[k]?.min !== undefined && nutrients[k] >= targets[k].min)
    ),
    energyDensity: grams > 0 ? Math.round((kcal / grams) * 100) / 100 : 0,
    saltGrams: saltAllowance(nutrients.sodium),
    nutrients: roundNutrients(nutrients),
    nutrientTargets: targets,
    ...(score ? { aminoAcidScore: score } : {}),
  };
}

/** A meal's flavors or textures, most common first (ties in first-seen order). */
function mostCommon<T extends string>(lists: readonly (readonly T[])[]): T[] {
  const counts = new Map<T, number>();
  for (const list of lists) for (const x of list) counts.set(x, (counts.get(x) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([x]) => x);
}

function toPlanMeal(
  draft: DraftMeal,
  locale: PlanLocale,
  deps: EngineDeps,
  req: NormalizedMealRequest,
  weekday?: number,
): { meal: DietPlanMeal; cost: number } {
  const foods = draft.items.map((it) => ({
    ...planFood(it.food, it.grams),
    ...(it.leftover ? { leftover: true as const } : {}),
    ...(it.role === "carry" ? { carry: true as const } : {}),
  }));
  const cost = draft.items.reduce((sum, it) => sum + (it.grams / 100) * effectiveCostPer100g(it.food, req), 0);
  const totals = sumFoods(foods);
  const cook = cookOf(req, draft.mealType);
  // Only what the user makes: the carried protein is packed from home, the rest comes from the mess.
  const made = isBought(cook) ? draft.items.filter((it) => it.role === "carry") : cook === "self" ? draft.items : [];
  const minutes = itemsMinutes(made, req);
  const flavorFinish =
    draft.mealType !== "snack" && cook === "self"
      ? rotateFlavorFirstVariant(
          draft.archetype.id,
          req.cuisine,
          (weekday ?? 0) * 7 + draft.slotIndex + req.variant,
          { allergies: req.allergies, avoid: req.avoid, diet: req.diet, fasting: req.fasting },
        ).finishNote
      : undefined;
  return {
    meal: {
      id: deps.newId(),
      name: mealName(draft),
      mealType: draft.mealType,
      ...(req.mealsPerDay === 2
        ? { slot: draft.slotIndex === 0 ? ("sehri" as const) : ("iftar" as const) }
        : req.ramzanMode && req.mealsPerDay === 3
          ? {
              slot:
                draft.slotIndex === 0
                  ? ("sehri" as const)
                  : draft.slotIndex === 1
                    ? ("iftar" as const)
                    : ("post_taraweeh" as const),
            }
          : {}),
      foods,
      totalCalories: totals.calories,
      totalMacros: { protein: totals.protein, fat: totals.fat, carbs: totals.carbs },
      estimatedCost: formatCurrency(cost, locale),
      fiber: round1(foods.reduce((sum, f) => sum + (f.fiber ?? 0), 0)),
      flavors: mostCommon<Flavor>(draft.items.map((it) => it.food.profile.flavors)),
      textures: mostCommon<Texture>(draft.items.map((it) => it.food.profile.textures)),
      ...(cook !== "self" ? { cook } : {}),
      ...(minutes.total > 0 ? { minutes } : {}),
      ...(draft.slotIndex === antiCravingSlotIndex(req) ? { antiCraving: true } : {}),
      ...(flavorFinish ? { flavorFinish } : {}),
    },
    cost,
  };
}

function formatCurrency(amount: number, locale: PlanLocale): string {
  return formatMoneyWhole(locale.currencySymbol, amount);
}

const BUDGET_NAMES: Record<string, true> = { budget: true, moderate: true, premium: true };
const BUDGET_LABEL: Record<BudgetTier, string> = {
  budget: "Budget-Friendly",
  moderate: "Balanced / Moderate",
  premium: "Flexible / Premium",
};

/** English labels for the generated notes. The app shows localized labels elsewhere. */
const CULINARY_LABEL: Record<ResolvedCulinary, string> = {
  indian: "Indian",
};

function planNotes(req: NormalizedMealRequest, dailyCost: string): string {
  const t = req.targets;
  const badge =
    req.goal === "lose" ? "Fat Loss & Cutting" : req.goal === "gain" ? "Muscle Hypertrophy & Bulking" : "Metabolic Maintenance";
  const summary =
    req.goal === "lose"
      ? `Caloric deficit with high protein (${t.protein}g) to maximize fat reduction while preserving lean muscle mass.`
      : req.goal === "gain"
        ? `Anabolic surplus with high complex carbs (${t.carbs}g) and optimal protein (${t.protein}g) to fuel hypertrophy.`
        : `Balanced energy and macronutrients (${t.protein}g P / ${t.carbs}g C / ${t.fat}g F) for body recomposition.`;
  const diet =
    req.diet === "vegetarian"
      ? "Vegetarian"
      : req.diet === "none"
        ? "Non-veg"
        : req.diet.charAt(0).toUpperCase() + req.diet.slice(1);
  const b12Note = req.diet === "vegan" ? " Include B12-fortified foods or a vitamin B12 supplement." : "";
  const rampNote =
    req.adaptationWeek !== undefined && req.adaptationWeek < 4
      ? ` Week ${req.adaptationWeek} gentle ramp: protein, fibre and prebiotics step up gradually over 3 weeks alongside hydration.`
      : "";
  return `${badge}: ${summary} Tailored for ${diet} lifestyle with authentic ${CULINARY_LABEL[req.cuisine]} staples (~${dailyCost} / day).${b12Note}${rampNote}`;
}

// --- Helpers -----------------------------------------------------------------------------

const kcalOf = macrosToKcal;

function scaleMacros(m: MacroNutrients, ratio: number): MacroNutrients {
  return { protein: m.protein * ratio, carbs: m.carbs * ratio, fat: m.fat * ratio };
}

function sumFoods(foods: DietPlanMealFood[]): MacroNutrients & { calories: number } {
  let protein = 0;
  let carbs = 0;
  let fat = 0;
  let calories = 0;
  for (const f of foods) {
    protein += f.macros.protein;
    carbs += f.macros.carbs;
    fat += f.macros.fat;
    calories += f.calories ?? Math.round(kcalOf(f.macros));
  }
  return { protein: round1(protein), carbs: round1(carbs), fat: round1(fat), calories };
}

function signature(names: string[]): string {
  return names
    .map((n) => n.toLowerCase())
    .sort()
    .join("|");
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

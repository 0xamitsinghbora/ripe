/**
 * Rules-based meal engine: builds a day of meals for the user's cuisine,
 * diet, allergies, budget, goal and macro targets, with no model. The same
 * request (and variant) always gives the same plan.
 * See .scratch/deterministic-plans/spec.md §D2.
 *
 * Per attempt: pick an archetype per meal slot, fill its roles from the
 * allowed foods (hard filters, then a seeded pick among the best scored),
 * size every portion together so the day hits its macros, round, repair,
 * then validate. A failed attempt retries with the next sub-seed.
 */
import type { MealPlanRequest, MealSwapRequest, PlanLocale } from "../../../../shared/api";
import type { MacroNutrients } from "../../../../shared/domain";
import type {
  DietPlan,
  DietPlanMeal,
  DietPlanMealFood,
  DietaryPreference,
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
  fiberBand,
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
  type CulinaryPreference,
  type FoodCategory,
  type FoodTemplate,
  getFoodDatabaseForCulinary,
  isFoodAllowed,
} from "../regionalDatabases";
import type { EngineDeps } from "./deps";
import {
  DAY_SLOTS,
  MEAL_ARCHETYPES,
  type FoodRole,
  type MealArchetype,
  type MealType,
  type ResolvedCulinary,
  type RoleSpec,
} from "./mealArchetypes";
import { hash32, mulberry32, pickTopK, stableStringify, weightedPick, type Rng } from "./random";

/** Bump whenever the output for the same input changes on purpose. */
export const MEAL_ENGINE_VERSION = 6;

const MAX_ATTEMPTS = 8;
const MAX_SWAP_VARIANTS = 12;

// --- Request normalization -------------------------------------------------------

export type BudgetTier = "budget" | "moderate" | "premium";
export type Goal = "lose" | "maintain" | "gain";

export type NormalizedMealRequest = {
  /** "veg" is folded into "vegetarian". */
  diet: DietaryPreference;
  cuisine: ResolvedCulinary;
  /** Lowercase, trimmed, sorted, without "none". */
  allergies: string[];
  budget: BudgetTier;
  goal: Goal;
  mealsPerDay: 3 | 4 | 5;
  targets: MacroNutrients;
  variant: number;
  /** Set on a plan's vegetarian day: the main day's diet, whose foods it steers away from. */
  mainDiet?: DietaryPreference;
  /** Foods the user doesn't want, lowercase and sorted; absent when there are none. */
  avoid?: string[];
  /** Sex and body weight, which set the micronutrient and amino acid targets; absent when unknown. */
  person?: { sex?: "male" | "female"; weightKg?: number };
};

export function normalizeMealRequest(request: MealPlanRequest): NormalizedMealRequest {
  const goal: Goal = request.profile?.goal ?? "maintain";
  const targets = request.targetMacros ?? defaultMacros(request.targetCalories ?? 2000, goal);
  const preference = (request.culinaryPreference ?? request.profile?.culinaryPreference ?? "auto") as CulinaryPreference;
  const { resolvedCulinary } = getFoodDatabaseForCulinary(
    preference,
    request.profile?.country ?? request.locale.countryCode
  );

  const diet = foldDiet(request.dietaryPreference ?? "none");
  const mainDiet = request.mainDiet ? foldDiet(request.mainDiet) : undefined;
  const allergies = [
    ...new Set((request.allergies ?? []).map((a) => a.toLowerCase().trim()).filter((a) => a && a !== "none")),
  ].sort();
  const avoid = [...new Set((request.avoidFoods ?? []).map((a) => a.toLowerCase().trim()).filter(Boolean))].sort();
  const sex = request.profile?.sex === "male" || request.profile?.sex === "female" ? request.profile.sex : undefined;
  const weight = request.profile?.weight;
  // Whole kilograms, so a weigh-in a few grams off doesn't reshuffle the plan.
  const weightKg = typeof weight === "number" && weight >= 25 && weight <= 300 ? Math.round(weight) : undefined;

  return {
    diet,
    cuisine: resolvedCulinary,
    allergies,
    budget: budgetTier(request.monthlyBudget ?? "moderate", request.locale.isIndianRegion),
    goal,
    mealsPerDay: request.mealsPerDay === 4 ? 4 : (request.mealsPerDay ?? 3) >= 5 ? 5 : 3,
    targets: { protein: targets.protein, carbs: targets.carbs, fat: targets.fat },
    variant: Math.max(0, Math.min(1_000_000, Math.round(request.variant ?? 0))) || 0,
    ...(mainDiet && mainDiet !== diet ? { mainDiet } : {}),
    // Only when set, so plans without dislikes keep their seeds.
    ...(avoid.length > 0 ? { avoid } : {}),
    ...(sex || weightKg ? { person: { ...(sex ? { sex } : {}), ...(weightKg ? { weightKg } : {}) } } : {}),
  };
}

/** The day's micronutrient, amino acid and fat-quality targets for the request. */
export function nutrientTargetsFor(req: NormalizedMealRequest): NutrientTargets {
  return dailyNutrientTargets({ ...req.person, kcal: kcalOf(req.targets) });
}

/** A food's tracked nutrients per 100 g (zeros for a food without a recipe, which a test forbids). */
export function foodNutrients(food: FoodTemplate): PlanNutrients {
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

function foldDiet(diet: DietaryPreference): DietaryPreference {
  return diet === "veg" ? "vegetarian" : diet;
}

/** Named tiers pass through; amounts are bucketed for the locale's currency. */
export function budgetTier(monthlyBudget: string, indianRegion: boolean): BudgetTier {
  if (monthlyBudget === "budget" || monthlyBudget === "moderate" || monthlyBudget === "premium") return monthlyBudget;
  const amount = parseInt(monthlyBudget.replace(/[^0-9]/g, ""), 10);
  if (!Number.isFinite(amount)) return "moderate";
  const [low, high] = indianRegion ? [5000, 12000] : [250, 600];
  return amount < low ? "budget" : amount >= high ? "premium" : "moderate";
}

export function defaultMacros(targetCalories: number, goal: string): MacroNutrients {
  const split =
    goal === "lose"
      ? { protein: 0.32, fat: 0.22, carbs: 0.46 }
      : goal === "gain"
        ? { protein: 0.25, fat: 0.25, carbs: 0.5 }
        : { protein: 0.28, fat: 0.24, carbs: 0.48 };
  return {
    protein: Math.round((targetCalories * split.protein) / 4),
    fat: Math.round((targetCalories * split.fat) / 9),
    carbs: Math.round((targetCalories * split.carbs) / 4),
  };
}

// --- Food facts ---------------------------------------------------------------------

export const kcalPer100 = (f: FoodTemplate) =>
  f.macrosPer100g.protein * 4 + f.macrosPer100g.carbs * 4 + f.macrosPer100g.fat * 9;

/** Poultry and red meat; protein-category foods that aren't fish or eggs count too. */
export const isMeatFood = (f: FoodTemplate) =>
  f.isMeat === true || (f.category === "protein" && !f.isFishOrSeafood && !f.isEgg);

/** Milk-derived foods (soy milk sits in the dairy category but is vegan). */
export const isDairyFood = (f: FoodTemplate) =>
  f.isDairy === true || (f.category === "dairy" && !f.dietary.includes("vegan"));

const isOil = (f: FoodTemplate) => f.macrosPer100g.fat >= 90;

/** Live cultures: dahi, yogurt, kimchi, kanji. */
const isProbiotic = (f: FoodTemplate) => f.profile.gut.includes("probiotic");

/** Sweet foods (yogurt, peanut butter) and savory ones (eggs, curries, tortillas) don't share a meal. */
export const tasteOf = (f: FoodTemplate): "sweet" | "savory" | "neutral" =>
  f.taste ?? (f.category === "protein" || f.category === "plant_protein" || f.category === "veg" ? "savory" : "neutral");

/** Foods that are normal to eat at more than one meal: grains and cooking oil. */
export const isStaple = (f: FoodTemplate) => f.category === "grain" || isOil(f);

/** "Steamed Sweet Potato (Yaki-Imo)" -> "Steamed Sweet Potato". */
export const shortName = (name: string) => name.replace(/\s*\(.*?\)/g, "").trim();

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
};

/**
 * Losing weight: vegetables are the cheapest volume there is, so the plate
 * gets more of them (up to 300 g a side) to stay full on fewer calories.
 * Gaining: a smaller side, so the plate isn't too filling to finish.
 */
const VOLUME_VEG_LIMITS: Limits = { min: 120, max: 300, maxKcal: 200 };
const LIGHT_VEG_LIMITS: Limits = { min: 60, max: 150, maxKcal: 150 };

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
  let max = Math.min(limits.max, byKcal);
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
export const SCORE_WEIGHTS = {
  /** Per place earlier in the role's category list. */
  categoryOrder: 1,
  /** Per cost tier away from the user's budget tier. */
  budgetFit: 1.2,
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
  mainDay?: { bySlot: ReadonlySet<string>[]; all: ReadonlySet<string> };
  /** The day's nutrient targets (`nutrientTargetsFor`). */
  targets: NutrientTargets;
};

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
  score -= W.budgetFit * Math.abs(TIER_RANK[food.costTier] - TIER_RANK[ctx.req.budget]);
  if (spec.role === "main_protein" || spec.role === "second_protein") score += W.proteinDensity * proteinShare;
  if (ctx.req.goal === "lose" && (spec.role === "main_protein" || spec.role === "carb_base")) {
    score += W.goalFit * proteinShare;
  }
  if (ctx.req.goal === "gain" && spec.role === "carb_base") score += W.goalFit * (food.macrosPer100g.carbs / 100);
  if (usedToday.has(name)) score -= W.stapleRepeat;
  if (ctx.mainDay?.bySlot[slotIndex]?.has(name)) score -= W.mainDaySameSlot;
  else if (ctx.mainDay?.all.has(name)) score -= W.mainDayUsed;
  if (isAvoided(food, ctx.avoid)) score -= W.avoid;
  return score + qualityScore(food, spec.role, ctx.req.goal, meal, day, ctx.targets) - limitPenalty(food, day, ctx);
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
export const energyDensity = (f: FoodTemplate) => kcalPer100(f) / 100;

/**
 * How filling a food is for its calories, about 0-1.6: low energy density
 * (water and bulk), fibre and protein all keep you full.
 */
export function fullness(f: FoodTemplate): number {
  const proteinShare = (f.macrosPer100g.protein * 4) / Math.max(1, kcalPer100(f));
  return 1 - Math.min(energyDensity(f), 4) / 4 + Math.min(f.profile.fiber, 10) / 20 + proteinShare / 2;
}

/** More than 45% of its calories from fat: salmon, eggs, cheese, avocado, nuts. */
const isRich = (f: FoodTemplate) => (f.macrosPer100g.fat * 9) / Math.max(1, kcalPer100(f)) > 0.45;
const isBright = (f: FoodTemplate) => f.profile.flavors.includes("sour") || f.profile.flavors.includes("fresh");
const isCrisp = (t: Texture) => t === "crispy" || t === "crunchy";

/** What the day's foods so far already bring, estimated at normal servings. */
type DayCoverage = {
  /** Vitamins and minerals, in their units. */
  nutrients: PlanNutrients;
  probiotic: boolean;
  prebiotic: boolean;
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
/** A serving that gives this share of a nutrient's daily target is a good source of it. */
const GOOD_SOURCE = 0.15;

function coverageOf(foods: readonly FoodTemplate[], targetKcal = 0): DayCoverage {
  const nutrients = emptyNutrients();
  for (const f of foods) addNutrients(nutrients, foodNutrients(f), f.defaultGrams);
  return {
    nutrients,
    probiotic: foods.some((f) => f.profile.gut.includes("probiotic")),
    prebiotic: foods.some((f) => f.profile.gut.includes("prebiotic")),
    fiber: foods.reduce((sum, f) => sum + (f.profile.fiber * f.defaultGrams) / 100, 0),
    fiberTarget: (FIBER_PER_1000_KCAL * targetKcal) / 1000,
  };
}

/** Vitamins and minerals the day hasn't reached yet that a normal serving of the food is a good source of. */
function microGapsFilled(food: FoodTemplate, day: DayCoverage, targets: NutrientTargets): number {
  const per100 = foodNutrients(food);
  let count = 0;
  for (const key of MICRO_KEYS) {
    const min = targets[key]?.min;
    if (!min || day.nutrients[key] >= min) continue;
    if ((per100[key] * food.defaultGrams) / 100 >= min * GOOD_SOURCE) count++;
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
  targets: NutrientTargets
): number {
  const W = SCORE_WEIGHTS;
  const p = food.profile;
  const fiber = W.fiber * (Math.min(p.fiber, 10) / 10);
  let score = 0;
  if (day.fiber < day.fiberTarget) score += fiber * (goal === "lose" ? 1.5 : 1);
  else if (day.fiber > day.fiberTarget * FIBER_PLENTY) score -= fiber;

  if (goal === "lose" && VOLUME_ROLES.has(role)) score += W.volume * fullness(food);
  if (goal === "gain" && (role === "carb_base" || role === "fat_add")) score += (W.volume / 2) * (Math.min(energyDensity(food), 4) / 4);

  const textures = new Set(meal.flatMap((f) => f.profile.textures));
  if (p.textures.some((t) => !textures.has(t))) score += W.texture;
  if (meal.length > 0 && p.textures.some(isCrisp) && ![...textures].some(isCrisp)) score += W.crunch;

  const flavors = new Set(meal.flatMap((f) => f.profile.flavors));
  score += W.flavor * Math.min(2, p.flavors.filter((f) => !flavors.has(f)).length);
  if ((isBright(food) && meal.some(isRich) && !meal.some(isBright)) || (isRich(food) && meal.some(isBright) && !meal.some(isRich))) {
    score += W.balance;
  }

  if (!day.probiotic && p.gut.includes("probiotic")) score += W.probiotic;
  if (!day.prebiotic && p.gut.includes("prebiotic")) score += W.prebiotic;
  score += W.micros * Math.min(4, microGapsFilled(food, day, targets));
  return score;
}

// --- Choosing foods ---------------------------------------------------------------------

export type Item = {
  food: FoodTemplate;
  role: FoodRole;
  optional: boolean;
  bounds: [number, number];
  grams: number;
  /** Every allowed food for the role, for the improvement pass. */
  alternatives: FoodTemplate[];
};

export type DraftMeal = {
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
/**
 * Whether a food can join a meal's other foods: kosher meals never mix meat
 * and dairy, and sweet and savory foods never share a meal.
 */
function fitsWith(food: FoodTemplate, others: readonly FoodTemplate[], kosher: boolean): boolean {
  const taste = tasteOf(food);
  return others.every(
    (o) =>
      o !== food &&
      !(kosher && ((isMeatFood(o) && isDairyFood(food)) || (isDairyFood(o) && isMeatFood(food)))) &&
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
  const kosher = ctx.req.diet === "kosher";
  const items: Item[] = [];
  const dayFoods = ctx.pool.filter((f) => usedToday.has(f.name.toLowerCase()));

  for (const spec of archetype.roles) {
    const alternatives = ctx.pool.filter(
      (f) =>
        spec.categories.includes(f.category) &&
        f.meals.includes(archetype.mealType) &&
        !(spec.exclude && isMeatFood(f)) &&
        !(spec.exclude === "meat_fish" && f.isFishOrSeafood) &&
        !(spec.noOil && isOil(f)) &&
        f.macrosPer100g.protein >= (spec.minProtein ?? 0) &&
        !(spec.starchy && f.macrosPer100g.carbs < f.macrosPer100g.protein) &&
        !(spec.probiotic && !f.profile.gut.includes("probiotic"))
    );
    if (spec.probiotic && coverageOf([...dayFoods, ...items.map((it) => it.food)]).probiotic) continue;
    const fits = alternatives.filter((f) => fitsWith(f, items.map((it) => it.food), kosher));
    if (fits.length === 0) {
      if (spec.optional) continue;
      return null;
    }
    // Foods the user doesn't want are a last resort: only for a required role
    // that nothing else can fill, and only once other meal shapes have failed.
    const wanted = fits.filter((f) => !isAvoided(f, ctx.avoid));
    const fresh = wanted.filter((f) => isStaple(f) || !usedToday.has(f.name.toLowerCase()));
    if (fresh.length === 0 && !allowRepeats) {
      if (spec.optional) continue;
      return null;
    }
    const allowed = fresh.length > 0 ? fresh : wanted;
    if (allowed.length === 0 && spec.optional) continue;
    const meal = items.map((it) => it.food);
    const day = coverageOf([...dayFoods, ...meal], kcalOf(ctx.req.targets));
    // A food that would take the day near a limit only when nothing else fits,
    // leaving room for the meals still to come. The day's first probiotic food
    // always stays: it meets a hard rule that may have no other way.
    const wide = allowed.length > 0 ? allowed : fits;
    const underLimits = wide.filter((f) => limitShare(f, day, ctx) <= LIMIT_PICK || (!day.probiotic && isProbiotic(f)));
    const candidates = underLimits.length > 0 ? underLimits : wide;
    const food = pickTopK(
      rng,
      candidates.map((f) => ({ item: f, score: scoreFood(f, spec, ctx, slotIndex, usedToday, meal, day), key: f.name }))
    );

    const bounds = gramBounds(food, spec.role, archetype.mealType, ctx.req.goal);
    items.push({
      food,
      role: spec.role,
      // A probiotic food (the fermented side, or kimchi picked as the veg
      // side) is how the day meets a hard rule: the solver may not drop it.
      optional: spec.optional === true && !isProbiotic(food),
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
    (a) => a.cuisine === ctx.req.cuisine && a.mealType === mealType && (!a.diets || a.diets.includes(ctx.req.diet))
  );
  // A day already rich in fibre leans away from a second plate of beans.
  const day = coverageOf(
    ctx.pool.filter((f) => usedToday.has(f.name.toLowerCase())),
    kcalOf(ctx.req.targets)
  );
  const fiberFull = day.fiber >= day.fiberTarget * LEGUME_FIBER_SHARE;
  const weightOf = (a: MealArchetype) => (fiberFull && a.roles.some((r) => r.starchy) ? LEGUME_WEIGHT_WHEN_FULL : 1);

  for (const allowRepeats of [false, true]) {
    let options = archetypes;
    while (options.length > 0) {
      const archetype = weightedPick(rng, options, options.map(weightOf));
      const items = fillRoles(archetype, ctx, slotIndex, usedToday, rng, allowRepeats);
      if (items) return { archetype, items };
      options = options.filter((a) => a !== archetype);
    }
  }
  return null;
}

function chooseDay(ctx: Context, rng: Rng): { meals: DraftMeal[]; missing: MealType[] } {
  const usedToday = new Set<string>();
  const meals: DraftMeal[] = [];
  const missing: MealType[] = [];
  DAY_SLOTS[ctx.req.mealsPerDay].forEach(({ mealType, calorieRatio }, slotIndex) => {
    const chosen = chooseMeal(ctx, slotIndex, mealType, usedToday, rng);
    if (!chosen) {
      missing.push(mealType);
      return;
    }
    for (const item of chosen.items) usedToday.add(item.food.name.toLowerCase());
    meals.push({ slotIndex, mealType, ...chosen, target: scaleMacros(ctx.req.targets, calorieRatio) });
  });
  return { meals, missing };
}

/** Day limits a plan must meet (spec §D2 step 7). */
export const TOLERANCE = { kcal: 0.05, proteinFloor: 0.95, carbs: 0.12, fat: 0.12 } as const;

// --- Portion solver ----------------------------------------------------------------------

/**
 * How much each relative error matters. Among the macros protein matters
 * most for every goal; calories matter more still, so when a food list can't
 * reach the protein target the day stays on its calories (a weight goal
 * depends on them) instead of overshooting to chase protein. Each weight is
 * divided by its tolerance squared (TOLERANCE), so being at the edge of the
 * protein floor costs as much as being at the edge of the carb range.
 */
export const MACRO_WEIGHTS = { protein: 3, carbs: 1, fat: 1.5, kcal: 8 } as const;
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
};

export type SolverGroup = {
  /** Indexes into the food list. */
  members: number[];
  target: MacroNutrients;
  weight: number;
  /** Grams of fibre to stay between; only the day group has one. */
  fiber?: { min: number; max: number };
  /** Amounts of LIMIT_ROWS nutrients to stay under; only the day group has them. */
  limits?: Partial<Record<(typeof LIMIT_ROWS)[number], number>>;
};

/** Limits the solver keeps portions under, after the five macro and fibre metrics. */
const LIMIT_ROWS = ["sfa", "sodium", "calcium", "cholesterol", "omega6"] as const;

/**
 * Fibre is a hard rule and macros aren't: leaving its band costs more than
 * missing the calories by the same share, so an infeasible macro target never
 * pushes fibre out of it.
 */
const FIBER_WEIGHT = (4 * MACRO_WEIGHTS.kcal) / TOLERANCE.kcal ** 2;
/** Aim inside the fibre band, so rounding to 5 g doesn't tip the day out of it. */
const FIBER_MARGIN = 0.05;
/** Protein, carbs, fat, kcal, fibre, then LIMIT_ROWS. */
const METRICS = 5 + LIMIT_ROWS.length;

/**
 * The least-squares system, stored sparsely: one row per group and metric
 * (protein, carbs, fat, kcal, fibre, then LIMIT_ROWS), and for each food only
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

function buildSystem(foods: SolverFood[], groups: SolverGroup[]): System {
  const W = [
    MACRO_WEIGHTS.protein / (1 - TOLERANCE.proteinFloor) ** 2,
    MACRO_WEIGHTS.carbs / TOLERANCE.carbs ** 2,
    MACRO_WEIGHTS.fat / TOLERANCE.fat ** 2,
    MACRO_WEIGHTS.kcal / TOLERANCE.kcal ** 2,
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
        weights[r] = group.weight * W[m]!;
        // Errors are relative to the target, so weights mean the same at any size.
        scale = Math.max(1, targets[m]!);
      } else if (m === 4) {
        if (!group.fiber) continue;
        const low = group.fiber.min * (1 + FIBER_MARGIN);
        const high = group.fiber.max * (1 - FIBER_MARGIN);
        weights[r] = group.weight * FIBER_WEIGHT;
        band[r] = 1;
        scale = Math.max(1, low);
        slack[r] = Math.max(0, high / scale - 1);
      } else {
        // A limit (saturated fat, sodium, calcium...): free anywhere under it.
        const limit = group.limits?.[LIMIT_ROWS[m - 5]!];
        if (limit === undefined) continue;
        weights[r] = group.weight * FIBER_WEIGHT;
        band[r] = 1;
        noFloor[r] = 1;
        scale = Math.max(1, limit * (1 - FIBER_MARGIN));
      }
      for (const i of group.members) {
        rows[i]!.push(r);
        coefs[i]!.push((foods[i]!.perGram[m] ?? 0) / scale);
      }
    }
  });
  return { weights, slack, band, noFloor, rowsOf: rows.map((r) => Int32Array.from(r)), coefsOf: coefs.map((c) => Float64Array.from(c)) };
}

/** Each row's relative error: sum of coefficient × grams, minus 1. */
function residuals(sys: System, grams: number[]): Float64Array {
  const res = new Float64Array(sys.weights.length).fill(-1);
  for (let i = 0; i < grams.length; i++) {
    const rows = sys.rowsOf[i]!;
    const coefs = sys.coefsOf[i]!;
    for (let k = 0; k < rows.length; k++) res[rows[k]!]! += coefs[k]! * grams[i]!;
  }
  return res;
}

/** The error a row counts: its residual, or for a band row the distance outside the band. */
function errorOf(sys: System, r: number, residual: number): number {
  if (!sys.band[r]) return residual;
  if (residual < 0) return sys.noFloor[r] ? 0 : residual;
  return residual > sys.slack[r]! ? residual - sys.slack[r]! : 0;
}

function objectiveOf(sys: System, res: Float64Array): number {
  let total = 0;
  for (let r = 0; r < res.length; r++) {
    const e = errorOf(sys, r, res[r]!);
    total += sys.weights[r]! * e * e;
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
  sweeps = SOLVER_SWEEPS
): { grams: number[]; error: number } {
  const sys = buildSystem(foods, groups);
  const { weights, rowsOf, coefsOf } = sys;
  const grams = start.map((g, i) => clamp(g, foods[i]!.optional ? 0 : foods[i]!.min, foods[i]!.max));
  let res = residuals(sys, grams);

  const setGram = (i: number, value: number) => {
    const delta = value - grams[i]!;
    if (delta === 0) return;
    const rows = rowsOf[i]!;
    const coefs = coefsOf[i]!;
    for (let k = 0; k < rows.length; k++) res[rows[k]!]! += coefs[k]! * delta;
    grams[i] = value;
  };

  for (let sweep = 0; sweep < sweeps; sweep++) {
    for (let i = 0; i < foods.length; i++) {
      const rows = rowsOf[i]!;
      const coefs = coefsOf[i]!;
      let num = 0;
      let den = 0;
      for (let k = 0; k < rows.length; k++) {
        const r = rows[k]!;
        const a = coefs[k]!;
        // A band row only pulls while the day is outside it, towards the edge it crossed.
        const e = errorOf(sys, r, res[r]!);
        if (sys.band[r] && e === 0) continue;
        num += weights[r]! * a * (e - a * grams[i]!);
        den += weights[r]! * a * a;
      }
      if (den === 0) continue;
      const food = foods[i]!;
      setGram(i, clamp(-num / den, food.optional ? 0 : food.min, food.max));
    }
  }

  // Optional foods the solver barely wants are dropped; the rest round to 5 g.
  for (let i = 0; i < foods.length; i++) {
    const food = foods[i]!;
    const g = grams[i]!;
    grams[i] = food.optional && g < food.min / 2 ? 0 : clamp(Math.round(g / GRAM_STEP) * GRAM_STEP, food.min, food.max);
  }
  res = residuals(sys, grams);

  for (let step = 0; step < REPAIR_STEPS; step++) {
    let best = { i: -1, delta: 0, gain: -1e-12 };
    for (let i = 0; i < foods.length; i++) {
      if (grams[i] === 0) continue;
      const rows = rowsOf[i]!;
      const coefs = coefsOf[i]!;
      for (const delta of [GRAM_STEP, -GRAM_STEP]) {
        const next = grams[i]! + delta;
        if (next < foods[i]!.min || next > foods[i]!.max) continue;
        let change = 0;
        for (let k = 0; k < rows.length; k++) {
          const r = rows[k]!;
          const before = errorOf(sys, r, res[r]!);
          const after = errorOf(sys, r, res[r]! + coefs[k]! * delta);
          change += weights[r]! * (after * after - before * before);
        }
        if (change < best.gain) best = { i, delta, gain: change };
      }
    }
    if (best.i < 0) break;
    setGram(best.i, grams[best.i]! + best.delta);
  }
  return { grams, error: objectiveOf(sys, res) };
}

function toSolverFood(item: Item): SolverFood {
  const m = item.food.macrosPer100g;
  const n = foodNutrients(item.food);
  return {
    perGram: [
      m.protein / 100,
      m.carbs / 100,
      m.fat / 100,
      kcalPer100(item.food) / 100,
      item.food.profile.fiber / 100,
      ...LIMIT_ROWS.map((k) => n[k] / 100),
    ],
    min: item.bounds[0],
    max: item.bounds[1],
    optional: item.optional,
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
  targets?: NutrientTargets
): { meals: DraftMeal[]; error: number } {
  const meals = chosen.map((m) => ({ ...m, items: m.items.map((it) => ({ ...it })) }));
  const items = meals.flatMap((m) => m.items);
  const foods = items.map(toSolverFood);
  const groups: SolverGroup[] = [];
  let offset = 0;
  for (const meal of meals) {
    const members = meal.items.map((_, i) => offset + i);
    offset += meal.items.length;
    groups.push({ members, target: meal.target, weight: dayTarget ? MEAL_GROUP_WEIGHT : 1 });
  }
  if (dayTarget) {
    const kcal = kcalOf(dayTarget);
    groups.push({
      members: items.map((_, i) => i),
      target: dayTarget,
      weight: 1,
      fiber: fiberBand(kcal),
      limits: {
        sfa: sfaLimit(kcal),
        sodium: FOOD_SODIUM_MAX_MG,
        calcium: targets?.calcium?.max,
        cholesterol: targets?.cholesterol?.max,
        omega6: targets?.omega6?.max,
      },
    });
  }

  const { grams, error } = solvePortions(
    foods,
    groups,
    items.map((it) => it.grams),
    sweeps
  );
  items.forEach((it, i) => (it.grams = grams[i]!));
  for (const meal of meals) meal.items = meal.items.filter((it) => it.grams > 0);
  return { meals, error };
}

// --- Fibre and gut health --------------------------------------------------------------

// The fibre band (a hard rule) lives in shared/plans/nutrients.ts, so the app reads the same limits.
export { FIBER_PER_1000_KCAL, fiberBand } from "../../../../shared/plans/nutrients";

/** Grams of saturated fat a day at most: 10% of energy (ICMR-NIN 2020). */
const sfaLimit = (kcal: number) => (kcal * 0.1) / 9;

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
    if (key === "sodium") continue;
    const max = targets[key]?.max;
    if (max !== undefined && n[key] > max) out.push(`${PLAN_NUTRIENTS[key].label.toLowerCase()} ${round1(n[key])} ${PLAN_NUTRIENTS[key].unit}, at most ${max}`);
  }
  if (n.sodium > FOOD_SODIUM_MAX_MG) out.push(`sodium ${Math.round(n.sodium)} mg before cooking salt, at most ${FOOD_SODIUM_MAX_MG}`);
  // Omega-6 has a floor too: an essential fatty acid (2.5% of energy, WHO/FAO).
  const n6 = targets.omega6?.min;
  if (n6 !== undefined && n.omega6 < n6) out.push(`omega-6 ${round1(n.omega6)} g, at least ${n6} g`);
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
function shortfallOf(n: PlanNutrients, targets: NutrientTargets): number {
  let total = 0;
  for (const key of SHORTFALL_KEYS) {
    const min = targets[key]?.min;
    if (min) total += Math.max(0, 1 - n[key] / min);
  }
  // The established prebiotics (inulin, FOS, GOS), by the gram.
  total += Math.max(0, 1 - (n.inulin + n.gos) / PREBIOTIC_MIN_G);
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

/**
 * Checks a sized day. `rules` are hard rules (diet, kosher, portion bounds,
 * repeats, names, missing meals); `macros` are the day's numeric limits,
 * which a small food list can make impossible to meet.
 */
export function validateMeals(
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
  if (totals.protein < t.protein * TOLERANCE.proteinFloor) macros.push(`protein ${totals.protein} g, target ${t.protein} g`);
  if (Math.abs(totals.carbs - t.carbs) > t.carbs * TOLERANCE.carbs) macros.push(`carbs ${totals.carbs} g, target ${t.carbs} g`);
  if (Math.abs(totals.fat - t.fat) > t.fat * TOLERANCE.fat) macros.push(`fat ${totals.fat} g, target ${t.fat} g`);

  // Gut health is a hard rule, not a nicety: fibre in its band, and a food
  // with live cultures every day the diet and cuisine have one.
  const items = meals.flatMap((m) => m.items);
  const fiber = items.reduce((sum, it) => sum + (it.food.profile.fiber * it.grams) / 100, 0);
  const band = fiberBand(targetKcal);
  if (fiber < band.min) rules.push(`fibre ${round1(fiber)} g, at least ${round1(band.min)} g`);
  if (fiber > band.max) rules.push(`fibre ${round1(fiber)} g, at most ${round1(band.max)} g`);
  if (probioticPossible(req) && !items.some((it) => it.food.profile.gut.includes("probiotic"))) {
    rules.push("no probiotic food");
  }
  if (prebioticPossible(req) && !items.some((it) => it.food.profile.gut.includes("prebiotic"))) {
    rules.push("no prebiotic food");
  }
  const nutrients = nutrientsOfItems(items);
  rules.push(...nutrientRules(nutrients, req, nutrientTargetsFor(req)));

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
    if (req.diet === "kosher" && meal.items.some((it) => isMeatFood(it.food)) && meal.items.some((it) => isDairyFood(it.food))) {
      rules.push(`${meal.mealType} mixes meat and dairy`);
    }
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

/** Whether the day can have a food with prebiotic fibre (legumes, oats, onions) in any of its meals. */
export function prebioticPossible(req: NormalizedMealRequest): boolean {
  const key = `${req.cuisine}|${req.diet}|${req.allergies.join(",")}|${req.mealsPerDay}`;
  let possible = prebioticCache.get(key);
  if (possible === undefined) {
    const mealTypes = new Set(DAY_SLOTS[req.mealsPerDay].map((s) => s.mealType));
    possible = poolFor(req).some((f) => f.profile.gut.includes("prebiotic") && f.meals.some((m) => mealTypes.has(m)));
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
  const key = `${req.cuisine}|${req.diet}|${req.allergies.join(",")}|${req.mealsPerDay}`;
  let possible = probioticCache.get(key);
  if (possible === undefined) {
    const mealTypes = new Set(DAY_SLOTS[req.mealsPerDay].map((s) => s.mealType));
    possible = poolFor(req).some(
      (f) =>
        f.profile.gut.includes("probiotic") &&
        (f.category === "veg" || f.category === "dairy") &&
        f.meals.some((m) => mealTypes.has(m))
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
};

function evaluate(chosen: DraftMeal[], missing: MealType[], req: NormalizedMealRequest, sweeps = SOLVER_SWEEPS): DayResult {
  const { meals, error } = sizeMeals(chosen, req.targets, sweeps, nutrientTargetsFor(req));
  const { rules, macros, nutrients } = validateMeals(meals, req, missing);
  return {
    chosen,
    meals,
    missing,
    violations: [...rules, ...macros],
    ruleBreaks: rules.length,
    error,
    shortfall: shortfallOf(nutrients, nutrientTargetsFor(req)),
  };
}

/** Shortfalls closer than this are a tie (so a solver's rounding doesn't decide). */
const SHORTFALL_TIE = 0.01;

/**
 * Fewer rule breaks first (a rule beats any macro), then fewer misses; between
 * days that meet every limit, more of the vitamin and mineral targets met;
 * then the smaller macro error. (A day still missing its macros is judged on
 * them alone, so the repair starts from the closest.)
 */
const isBetter = (a: DayResult, b: DayResult) =>
  a.ruleBreaks !== b.ruleBreaks
    ? a.ruleBreaks < b.ruleBreaks
    : a.violations.length !== b.violations.length
      ? a.violations.length < b.violations.length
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
function improveDay(day: DayResult, req: NormalizedMealRequest): DayResult {
  let current = day;
  let fixRounds = 0;
  let nutrientRounds = 0;
  for (;;) {
    const fixing = current.violations.length > 0;
    if (fixing ? fixRounds++ >= IMPROVE_ROUNDS : nutrientRounds++ >= NUTRIENT_ROUNDS || current.shortfall < SHORTFALL_TIE) break;
    let best = current;
    const roles = current.ruleBreaks > 0 || !fixing ? ALL_ROLES : MACRO_ROLES;
    const probiotics = current.chosen.flatMap((m) => m.items).filter((it) => it.food.profile.gut.includes("probiotic")).length;
    current.chosen.forEach((meal, mi) => {
      meal.items.forEach((item, ii) => {
        if (!roles.has(item.role)) return;
        // Never swap away the day's only probiotic food.
        const lastProbiotic = probiotics === 1 && item.food.profile.gut.includes("probiotic");
        for (const alt of item.alternatives) {
          // Repairing: the first clean day will do; polishing goes on to the end.
          if (fixing && best.violations.length === 0) return;
          const others = meal.items.filter((_, k) => k !== ii).map((it) => it.food);
          if (alt === item.food || !fitsWith(alt, others, req.diet === "kosher")) continue;
          if (lastProbiotic && !alt.profile.gut.includes("probiotic")) continue;
          // Never trade a macro miss for a repeated food: only staples may repeat.
          if (!isStaple(alt) && current.meals.some((m) => m.items.some((other) => other.food === alt))) continue;
          if (isAvoided(alt, req.avoid ?? [])) continue;
          // Polishing keeps to the user's budget: never a food further from their tier.
          if (!fixing && Math.abs(TIER_RANK[alt.costTier] - TIER_RANK[req.budget]) > Math.abs(TIER_RANK[item.food.costTier] - TIER_RANK[req.budget])) continue;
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
          // Polishing only swaps for a real gain, so plans keep their variety
          // instead of all drifting to the same few nutrient-dense foods.
          if (!fixing && (result.violations.length > 0 || result.shortfall > current.shortfall - POLISH_MIN_GAIN)) continue;
          if (isBetter(result, best)) best = result;
        }
      });
    });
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
  return database.filter((f) => isFoodAllowed(f, req.diet, req.allergies)).sort((a, b) => (a.name < b.name ? -1 : 1));
}

/** The best day over up to MAX_ATTEMPTS sub-seeds: fewest violations, then smallest macro error. */
function bestDay(req: NormalizedMealRequest): DayResult {
  let mainDay: Context["mainDay"];
  if (req.mainDiet) {
    const main = bestDay({ ...req, diet: req.mainDiet, mainDiet: undefined });
    const bySlot: Set<string>[] = [];
    for (const meal of main.meals) bySlot[meal.slotIndex] = new Set(meal.items.map((it) => it.food.name.toLowerCase()));
    mainDay = { bySlot, all: new Set(bySlot.flatMap((s) => (s ? [...s] : []))) };
  }
  const ctx: Context = { req, pool: poolFor(req), avoid: req.avoid ?? [], mainDay, targets: nutrientTargetsFor(req) };

  let best: DayResult | null = null;
  // A day still breaking a hard rule (no meal shape held a probiotic food, say) gets more seeds.
  for (let attempt = 0; attempt < MAX_ATTEMPTS || (best!.ruleBreaks > 0 && attempt < MAX_ATTEMPTS * 2); attempt++) {
    const rng = mulberry32(hash32(`${stableStringify(req)}:${MEAL_ENGINE_VERSION}:${attempt}`));
    const { meals, missing } = chooseDay(ctx, rng);
    const result = evaluate(meals, missing, req);
    if (!best || isBetter(result, best)) best = result;
  }
  return improveDay(best!, req);
}

/** The sized day behind a plan, with each food's archetype role: for tests and reports. */
export function planMealDay(request: MealPlanRequest): { meals: DraftMeal[]; violations: MealViolation[] } {
  const { meals, violations } = bestDay(normalizeMealRequest(request));
  return { meals, violations };
}

export type MealEngineResult = { plan: DietPlan; violations: MealViolation[] };

export function generateRulesMealPlan(request: MealPlanRequest, deps: EngineDeps): MealEngineResult {
  const req = normalizeMealRequest(request);
  const { meals: drafts, violations } = bestDay(req);
  const currency = currencyMultiplier(request.locale, req.cuisine);
  const id = deps.newId();

  let dailyCost = 0;
  const meals = drafts.map((draft) => {
    const { meal, cost } = toPlanMeal(draft, request.locale, currency, deps);
    dailyCost += cost;
    return meal;
  });
  const totals = sumFoods(meals.flatMap((m) => m.foods));
  const monthlyBudget = request.monthlyBudget ?? "moderate";
  const tierLabel = BUDGET_LABEL[req.budget];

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
      meals,
      totalCalories: totals.calories,
      totalMacros: { protein: totals.protein, fat: totals.fat, carbs: totals.carbs },
      nutrition: dayNutrition(drafts, nutrientTargetsFor(req), kcalOf(req.targets)),
      notes: planNotes(req, formatCurrency(dailyCost, request.locale)),
      budgetAnalysis: {
        estimatedMonthlyTotal: `~${formatCurrency(Math.round(dailyCost * 30), request.locale)} / mo`,
        budgetTier: monthlyBudget in BUDGET_NAMES ? tierLabel : monthlyBudget,
        costSavingTips: [
          `Emphasize regional ${CULINARY_LABEL[req.cuisine]} staples to optimize nutrient density per grocery dollar.`,
          "Buy whole grains and dried legumes in bulk for 30-40% savings per serving.",
          "Prep ingredients in batches twice weekly to eliminate unnecessary food waste.",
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
 * Other meals that could take `meal`'s place: same slot, diet, allergies and
 * budget, sized to the meal's macros and within 5% of its calories.
 */
export function suggestRulesMealSwaps(request: MealSwapRequest, deps: EngineDeps, count = 3): DietPlanMeal[] {
  const { meal } = request;
  const target = meal.totalMacros ?? sumFoods(meal.foods);
  const mealCalories = meal.totalCalories || kcalOf(target);
  if (mealCalories <= 0) return [];

  const req = normalizeMealRequest({ ...request, targetMacros: target, mealsPerDay: request.mealsPerDay });
  const slots = DAY_SLOTS[req.mealsPerDay];
  const slotIndex = Math.min(Math.max(0, request.slotIndex), slots.length - 1);
  const mealType = meal.mealType ?? slots[slotIndex]!.mealType;
  const avoid = [...new Set([...(req.avoid ?? []), ...meal.foods.map((f) => f.name.toLowerCase())])].sort();
  const ctx: Context = { req, pool: poolFor(req), avoid, targets: nutrientTargetsFor(req) };
  const currency = currencyMultiplier(request.locale, req.cuisine);
  const seed = stableStringify({ req, mealType, avoid });

  const seen = new Set<string>([signature(meal.foods.map((f) => f.name))]);
  const alternatives: DietPlanMeal[] = [];
  for (let variant = 1; variant <= MAX_SWAP_VARIANTS && alternatives.length < count; variant++) {
    const rng = mulberry32(hash32(`${seed}:${MEAL_ENGINE_VERSION}:swap:${variant}`));
    const chosen = chooseMeal(ctx, slotIndex, mealType, new Set(), rng);
    if (!chosen) continue;
    const [draft] = sizeMeals([{ slotIndex, mealType, ...chosen, target }], null).meals;
    if (!draft) continue;

    const calories = sumFoods(draft.items.map((it) => planFood(it.food, it.grams))).calories;
    if (Math.abs(calories - mealCalories) > mealCalories * TOLERANCE.kcal) continue;
    const key = signature(draft.items.map((it) => it.food.name));
    if (seen.has(key)) continue;
    seen.add(key);
    alternatives.push(toPlanMeal(draft, request.locale, currency, deps).meal);
  }
  return alternatives;
}

// --- Output ------------------------------------------------------------------------------

export function mealName(meal: { archetype: MealArchetype; items: Item[] }): string {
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

export const MICRONUTRIENTS: Micronutrient[] = [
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
export function dayNutrition(meals: readonly { items: readonly Item[] }[], targets: NutrientTargets, targetKcal: number): PlanNutrition {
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
  const band = fiberBand(targetKcal);
  const score = aminoAcidScore(nutrients, protein);
  return {
    fiber: round1(foods.reduce((sum, f) => sum + (f.fiber ?? 0), 0)),
    fiberTarget: Math.round(band.min),
    fiberMax: Math.round(band.max),
    probiotics: named("probiotic"),
    prebiotics: named("prebiotic"),
    // A day is rich in a nutrient when its foods reach the daily target.
    richIn: MICRONUTRIENTS.filter((m) =>
      m === "omega3"
        ? nutrients.ala + nutrients.epa + nutrients.dha >= OMEGA3_RICH_GRAMS
        : (RICH_IN_KEYS[m] ?? []).some((k) => targets[k]?.min !== undefined && nutrients[k] >= targets[k]!.min!)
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

function toPlanMeal(draft: DraftMeal, locale: PlanLocale, currency: number, deps: EngineDeps): { meal: DietPlanMeal; cost: number } {
  const foods = draft.items.map((it) => planFood(it.food, it.grams));
  const cost = draft.items.reduce((sum, it) => sum + (it.grams / 100) * it.food.costPer100g * currency, 0);
  const totals = sumFoods(foods);
  return {
    meal: {
      id: deps.newId(),
      name: mealName(draft),
      mealType: draft.mealType,
      foods,
      totalCalories: totals.calories,
      totalMacros: { protein: totals.protein, fat: totals.fat, carbs: totals.carbs },
      estimatedCost: formatCurrency(cost, locale),
      fiber: round1(foods.reduce((sum, f) => sum + (f.fiber ?? 0), 0)),
      flavors: mostCommon<Flavor>(draft.items.map((it) => it.food.profile.flavors)),
      textures: mostCommon<Texture>(draft.items.map((it) => it.food.profile.textures)),
    },
    cost,
  };
}

/** Food costs are in INR for the Indian database and USD for the others. */
const INR_PER_USD = 80;

function currencyMultiplier(locale: PlanLocale, cuisine: ResolvedCulinary): number {
  if (locale.isIndianRegion && cuisine !== "indian") return INR_PER_USD;
  if (!locale.isIndianRegion && cuisine === "indian") return 1 / INR_PER_USD;
  return 1;
}

export function formatCurrency(amount: number, locale: PlanLocale): string {
  if (locale.isIndianRegion) return `${locale.currencySymbol}${Math.round(amount).toLocaleString("en-IN")}`;
  if (amount < 10) return `${locale.currencySymbol}${amount.toFixed(2)}`;
  return `${locale.currencySymbol}${Math.round(amount).toLocaleString("en-US")}`;
}

const BUDGET_NAMES: Record<string, true> = { budget: true, moderate: true, premium: true };
const BUDGET_LABEL: Record<BudgetTier, string> = {
  budget: "Budget-Friendly",
  moderate: "Balanced / Moderate",
  premium: "Flexible / Premium",
};

/** English labels for the generated notes. The app shows localized labels elsewhere. */
const CULINARY_LABEL: Record<ResolvedCulinary, string> = {
  east_asian: "East Asian",
  mediterranean: "Mediterranean",
  latin_american: "Latin American",
  middle_eastern: "Middle Eastern",
  indian: "Indian",
  global: "Global",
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
    req.diet === "vegetarian" ? "Vegetarian" : req.diet === "none" ? "Balanced" : req.diet.charAt(0).toUpperCase() + req.diet.slice(1);
  return `${badge}: ${summary} Tailored for ${diet} lifestyle with authentic ${CULINARY_LABEL[req.cuisine]} staples (~${dailyCost} / day).`;
}

// --- Helpers -----------------------------------------------------------------------------

function kcalOf(m: MacroNutrients): number {
  return m.protein * 4 + m.carbs * 4 + m.fat * 9;
}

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

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

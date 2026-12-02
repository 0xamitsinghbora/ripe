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
export const MEAL_ENGINE_VERSION = 3;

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
  mealsPerDay: 3 | 4;
  targets: MacroNutrients;
  variant: number;
  /** Set on a plan's vegetarian day: the main day's diet, whose foods it steers away from. */
  mainDiet?: DietaryPreference;
  /** Foods the user doesn't want, lowercase and sorted; absent when there are none. */
  avoid?: string[];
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

  return {
    diet,
    cuisine: resolvedCulinary,
    allergies,
    budget: budgetTier(request.monthlyBudget ?? "moderate", request.locale.isIndianRegion),
    goal,
    mealsPerDay: request.mealsPerDay === 4 ? 4 : 3,
    targets: { protein: targets.protein, carbs: targets.carbs, fat: targets.fat },
    variant: Math.max(0, Math.min(1_000_000, Math.round(request.variant ?? 0))) || 0,
    ...(mainDiet && mainDiet !== diet ? { mainDiet } : {}),
    // Only when set, so plans without dislikes keep their seeds.
    ...(avoid.length > 0 ? { avoid } : {}),
  };
}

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
  return [Math.min(min, Math.max(limits.min, max)), Math.max(limits.min, max)];
}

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
} as const;

const TIER_RANK: Record<BudgetTier, number> = { budget: 0, moderate: 1, premium: 2 };

type Context = {
  req: NormalizedMealRequest;
  /** Allowed foods, sorted by name. */
  pool: FoodTemplate[];
  /** Foods to leave out whenever anything else fits (see `isAvoided`). */
  avoid: readonly string[];
  mainDay?: { bySlot: ReadonlySet<string>[]; all: ReadonlySet<string> };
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
  return score + qualityScore(food, spec.role, ctx.req.goal, meal, day);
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

/** What the day's foods so far already bring; fibre is estimated at normal servings. */
type DayCoverage = {
  micros: ReadonlySet<Micronutrient>;
  probiotic: boolean;
  prebiotic: boolean;
  fiber: number;
  fiberTarget: number;
};

/** Past this share of the fibre target, more fibre counts against a food. */
const FIBER_PLENTY = 1.6;

function coverageOf(foods: readonly FoodTemplate[], targetKcal = 0): DayCoverage {
  return {
    micros: new Set(foods.flatMap((f) => f.profile.richIn)),
    probiotic: foods.some((f) => f.profile.gut.includes("probiotic")),
    prebiotic: foods.some((f) => f.profile.gut.includes("prebiotic")),
    fiber: foods.reduce((sum, f) => sum + (f.profile.fiber * f.defaultGrams) / 100, 0),
    fiberTarget: (FIBER_PER_1000_KCAL * targetKcal) / 1000,
  };
}

const VOLUME_ROLES = new Set<FoodRole>(["main_protein", "second_protein", "carb_base", "veg_side", "fruit"]);

function qualityScore(food: FoodTemplate, role: FoodRole, goal: Goal, meal: readonly FoodTemplate[], day: DayCoverage): number {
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
  score += W.micros * Math.min(4, p.richIn.filter((m) => !day.micros.has(m)).length);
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
    const candidates = allowed.length > 0 ? allowed : fits;
    const meal = items.map((it) => it.food);
    const day = coverageOf([...dayFoods, ...meal], kcalOf(ctx.req.targets));
    const food = pickTopK(
      rng,
      candidates.map((f) => ({ item: f, score: scoreFood(f, spec, ctx, slotIndex, usedToday, meal, day), key: f.name }))
    );

    const bounds = gramBounds(food, spec.role, archetype.mealType, ctx.req.goal);
    items.push({
      food,
      role: spec.role,
      optional: spec.optional === true,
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
  /** Protein, carbs, fat and kcal per gram. */
  perGram: [number, number, number, number];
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
};

/**
 * The least-squares system, stored sparsely: one row per group and metric
 * (protein, carbs, fat, kcal), and for each food only the rows it is in (its
 * meal's and the day's).
 */
type System = {
  weights: Float64Array;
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
  const weights = new Float64Array(groups.length * 4);
  const rows: number[][] = foods.map(() => []);
  const coefs: number[][] = foods.map(() => []);
  groups.forEach((group, g) => {
    const t = group.target;
    const targets = [t.protein * PROTEIN_AIM, t.carbs, t.fat, t.protein * 4 + t.carbs * 4 + t.fat * 9];
    for (let m = 0; m < 4; m++) {
      const r = g * 4 + m;
      weights[r] = group.weight * W[m]!;
      // Errors are relative to the target, so weights mean the same at any size.
      const scale = Math.max(1, targets[m]!);
      for (const i of group.members) {
        rows[i]!.push(r);
        coefs[i]!.push(foods[i]!.perGram[m]! / scale);
      }
    }
  });
  return { weights, rowsOf: rows.map((r) => Int32Array.from(r)), coefsOf: coefs.map((c) => Float64Array.from(c)) };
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

function objectiveOf(sys: System, res: Float64Array): number {
  let total = 0;
  for (let r = 0; r < res.length; r++) total += sys.weights[r]! * res[r]! * res[r]!;
  return total;
}

/**
 * Finds grams that minimize the weighted squared macro error within each
 * food's bounds: projected coordinate descent (fixed sweeps, fixed order),
 * then rounding to 5 g and a few greedy ±5 g repair steps. Returns 0 grams
 * for optional foods it dropped, and the weighted squared error left.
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
        num += weights[r]! * a * (res[r]! - a * grams[i]!);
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
          const after = res[r]! + coefs[k]! * delta;
          change += weights[r]! * (after * after - res[r]! * res[r]!);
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
  return {
    perGram: [m.protein / 100, m.carbs / 100, m.fat / 100, kcalPer100(item.food) / 100],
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
  sweeps = SOLVER_SWEEPS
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
  if (dayTarget) groups.push({ members: items.map((_, i) => i), target: dayTarget, weight: 1 });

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
): { rules: MealViolation[]; macros: MealViolation[] } {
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
  return { rules, macros };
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
};

function evaluate(chosen: DraftMeal[], missing: MealType[], req: NormalizedMealRequest, sweeps = SOLVER_SWEEPS): DayResult {
  const { meals, error } = sizeMeals(chosen, req.targets, sweeps);
  const { rules, macros } = validateMeals(meals, req, missing);
  return { chosen, meals, missing, violations: [...rules, ...macros], ruleBreaks: rules.length, error };
}

/** Fewer rule breaks first (a rule beats any macro), then fewer misses, then the smaller macro error. */
const isBetter = (a: DayResult, b: DayResult) =>
  a.ruleBreaks !== b.ruleBreaks
    ? a.ruleBreaks < b.ruleBreaks
    : a.violations.length !== b.violations.length
      ? a.violations.length < b.violations.length
      : a.error < b.error - 1e-12;

const IMPROVE_ROUNDS = 3;
/** Roles whose food choice moves the day's macros; sides barely do. */
const MACRO_ROLES = new Set<FoodRole>(["main_protein", "second_protein", "carb_base", "fat_add"]);

/**
 * Macro-aware repair for a day that still misses its limits: tries every
 * allowed alternative for every food (fixed order) and keeps the single swap
 * that helps most, for a few rounds.
 */
function improveDay(day: DayResult, req: NormalizedMealRequest): DayResult {
  let current = day;
  for (let round = 0; round < IMPROVE_ROUNDS && current.violations.length > 0; round++) {
    let best = current;
    current.chosen.forEach((meal, mi) => {
      meal.items.forEach((item, ii) => {
        if (!MACRO_ROLES.has(item.role)) return;
        for (const alt of item.alternatives) {
          if (best.violations.length === 0) return;
          const others = meal.items.filter((_, k) => k !== ii).map((it) => it.food);
          if (alt === item.food || !fitsWith(alt, others, req.diet === "kosher")) continue;
          // Never trade a macro miss for a repeated food: only staples may repeat.
          if (!isStaple(alt) && current.meals.some((m) => m.items.some((other) => other.food === alt))) continue;
          if (isAvoided(alt, req.avoid ?? [])) continue;
          // The fermented side is the day's one probiotic food; don't add another beside it.
          if (alt.profile.gut.includes("probiotic") && current.chosen.some((m) => m.items.some((it) => it.role === "fermented_side"))) continue;
          const bounds = gramBounds(alt, item.role, meal.mealType, req.goal);
          const swapped: Item = { ...item, food: alt, bounds, grams: startGrams(alt, item.role, bounds, req.goal) };
          const chosen = current.chosen.map((m, j) =>
            j === mi ? { ...m, items: m.items.map((it, k) => (k === ii ? swapped : it)) } : m
          );
          const result = evaluate(chosen, current.missing, req, QUICK_SWEEPS);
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
  const ctx: Context = { req, pool: poolFor(req), avoid: req.avoid ?? [], mainDay };

  let best: DayResult | null = null;
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const rng = mulberry32(hash32(`${stableStringify(req)}:${MEAL_ENGINE_VERSION}:${attempt}`));
    const { meals, missing } = chooseDay(ctx, rng);
    const result = evaluate(meals, missing, req);
    if (!best || isBetter(result, best)) best = result;
    if (result.violations.length === 0) return result;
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
      nutrition: dayNutrition(drafts),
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
  const ctx: Context = { req, pool: poolFor(req), avoid };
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

/** Grams of fibre to aim for: 14 g per 1000 kcal. */
export const FIBER_PER_1000_KCAL = 14;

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

/** A sized day's nutrition beyond macros. */
export function dayNutrition(meals: readonly { items: readonly Item[] }[]): PlanNutrition {
  const items = meals.flatMap((m) => m.items);
  const foods = items.map((it) => planFood(it.food, it.grams));
  const kcal = foods.reduce((sum, f) => sum + (f.calories ?? 0), 0);
  const grams = foods.reduce((sum, f) => sum + f.grams, 0);
  const named = (gut: "probiotic" | "prebiotic") => [
    ...new Set(items.filter((it) => it.food.profile.gut.includes(gut)).map((it) => it.food.label)),
  ];
  return {
    fiber: round1(foods.reduce((sum, f) => sum + (f.fiber ?? 0), 0)),
    fiberTarget: Math.round((FIBER_PER_1000_KCAL * kcal) / 1000),
    probiotics: named("probiotic"),
    prebiotics: named("prebiotic"),
    richIn: MICRONUTRIENTS.filter((m) => items.some((it) => it.food.profile.richIn.includes(m))),
    energyDensity: grams > 0 ? Math.round((kcal / grams) * 100) / 100 : 0,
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

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

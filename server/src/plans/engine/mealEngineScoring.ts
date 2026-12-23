/**
 * Slot eligibility, cooking-time budgets, food preference scoring, and meal quality metrics.
 */
import type { Goal } from "../../../../shared/domain";
import { isLiquidMilkFood, skinFoodFocus, type SkinMicro } from "../../../../shared/skin/skinFood";
import { cookSpec, foodMinutes, mealMinutes } from "../../../../shared/plans/cookTime";
import { canCook } from "../../../../shared/plans/kitchen";
import { getFoodDatabaseForCulinary, isFoodAllowed } from "../../../../shared/plans/regionalDatabases";
import { foodMatchesPantry } from "../../../../shared/plans/pantry";
import type { DietaryPreference, Texture } from "../../../../shared/plans";
import { addPlanNutrientsInPlace, emptyNutrients, FIBER_PER_1000_KCAL, FOOD_SODIUM_MAX_MG, type NutrientTargets, type PlanNutrientKey } from "../../../../shared/plans/nutrients";
import { adaptationStateForWeek, rampedFiberPlentyRatio } from "../../../../shared/plans/adaptation";
import type { BudgetTier, FoodTemplate } from "../../../../shared/plans/regionalDatabases";
import { computeStepFloor } from "../../../../shared/planning/constraintParsers";
import { daySlots, type FoodRole, type MealType, type RoleSpec } from "./mealArchetypes";
import { isOil, kcalPer100, mainIngredients, regionFit, shortName } from "./mealEngineFoodFacts";
import { kcalOf, sfaLimit } from "./mealEngineNutrients";
import { cookOf, effectiveBanditScoreDelta, effectiveCostPer100g, foodNutrients, isAvoided, isBought } from "./mealEngineRequest";
import type { Context, DayCoverage, NormalizedMealRequest } from "./mealEngineTypes";

// --- Scoring ----------------------------------------------------------------------------

/** Soft preferences when choosing a food for a role. Hard rules are filters, not scores. */
export const SCORE_WEIGHTS = {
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
export const LIMIT_NEAR = 0.7;
/** Past this share of a limit, a food is picked only when nothing else fits. */
export const LIMIT_PICK = 0.8;
/** kcal of a day of normal servings: portions scale from it to the day's target. */
export const SERVING_DAY_KCAL = 2000;

export const TIER_RANK: Record<BudgetTier, number> = { budget: 0, moderate: 1, premium: 2 };

export function antiCravingSlotIndex(req: Pick<NormalizedMealRequest, "mealsPerDay" | "fasting">): number {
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
export const EVERYDAY_DAIRY = /\b(dahi|curd|chaas|buttermilk|milk|yogh?urt|kefir)\b/i;
export const DAIRY_DISH = /\b(hung|chakka|strained|greek|labneh|paneer|rice|poha|shake)\b/i;

export function weekNeighborBlocked(food: FoodTemplate, ctx: Context, slotIndex: number): boolean {
  const { week } = ctx;
  if (!week || repeatsFreely(food)) return false;
  return week.neighbors[slotIndex]?.has(food.name.toLowerCase()) === true;
}

/** Whether the week rules turn the dish down here: planned twice already, or in this slot yesterday or tomorrow. */
export function weekBlocked(food: FoodTemplate, ctx: Context, slotIndex: number): boolean {
  const { week } = ctx;
  if (!week || repeatsFreely(food)) return false;
  const name = food.name.toLowerCase();
  return (week.counts.get(name) ?? 0) >= MAX_WEEK_REPEATS || week.neighbors[slotIndex]?.has(name) === true;
}

// --- Time and who cooks ------------------------------------------------

/** A snack is quick whatever the meals get: fruit, nuts, chai. */
export const SNACK_MINUTES = 10;
/** A meal may run this far over the user's minutes before it is turned down: 15 -> 20, 30 -> 40. */
export const TIME_SLACK = 4 / 3;

/** Minutes the user has for the meal in a slot; undefined: no limit, or someone else makes it. */
export function slotMinutes(req: NormalizedMealRequest, mealType: MealType, weekday?: number): number | undefined {
  if (!req.time || cookOf(req, mealType) !== "self") return undefined;
  const weekend = weekday === 0 || weekday === 6;
  const limit = weekend ? req.time.weekend : req.time.weekday;
  if (limit === undefined) return undefined;
  return mealType === "snack" ? Math.min(limit, SNACK_MINUTES) : limit;
}

/** Hands-on minutes the user's limit is measured in: dal in the cooker runs while they do the rest. */
export const handsOn = (items: readonly { food: FoodTemplate; leftover?: true }[], req: NormalizedMealRequest) =>
  itemsMinutes(items, req).active;

/** Minutes to make a meal's foods, leftovers only reheated. */
export function itemsMinutes(items: readonly { food: FoodTemplate; leftover?: true }[], req: NormalizedMealRequest) {
  return mealMinutes(items.map((it) => foodMinutes(it.food, req.pressureCooker, it.leftover === true)));
}

/** What a mess, canteen or tiffin service serves: everyday dishes, not premium or specialty foods. */
export const isMessFood = (f: FoodTemplate) =>
  f.regions?.length !== 0 && f.costTier !== "premium" && !f.noStoveOnly && !NOT_MESS_FOOD.test(f.name);
/** Home or gym foods a hostel mess or tiffin service doesn't make. */
export const NOT_MESS_FOOD = /\b(tofu|tikka|grilled|hung|chakka|overnight|oats|sattu|kanji|flax|egg white|soy nuts)\b/i;

/** Home/hostel-only dishes or raw cooking oils not ordered individually at hotels or restaurants. */
export const NOT_DINING_OUT_FOOD =
  /\b(soya|soy nuts|hung|chakka|overnight|oats|sattu|kanji|flax|sprouted|matki usal|poriyal|lauki|tori|sweet potato|dahi poha|khaman dhokla|methi thepla|kettle|mustard oil|groundnut oil|coconut oil|gingelly oil)\b/i;
export const isDiningOutFood = (f: FoodTemplate, diet: DietaryPreference) =>
  f.regions?.length !== 0 &&
  !NOT_DINING_OUT_FOOD.test(f.name) &&
  (!f.noStoveOnly || /\b(bread|milk|moongphali)\b/i.test(f.name)) &&
  (diet === "vegan" || !/\btofu\b/i.test(f.name));

/** Taken from home to a mess meal: bought ready or a few minutes' work, and keeps for a few hours. */
export const isPortable = (f: FoodTemplate) => {
  const c = cookSpec(f);
  return c.active <= 5 && c.passive <= 12 && (c.keepsDays >= 1 || c.active === 0) && c.prep !== "marinate";
};

/** Whether any meal slot on the day is bought from a mess, canteen, tiffin, or restaurant. */
export function poolFor(req: NormalizedMealRequest): FoodTemplate[] {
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
        (req.fasting ? f.fasting === true : !f.fastingOnly),
    )
    .sort((a, b) => (a.name < b.name ? -1 : 1));
}

export function hasBoughtSlot(req: NormalizedMealRequest): boolean {
  return daySlots(req.cuisine, req.mealsPerDay, req.ramzanMode, req.skipBreakfast).some((s) =>
    isBought(cookOf(req, s.mealType)),
  );
}

/** Whether `f` can be used in `mealType` given `req.kitchen` and `req.cooks`. */
export function canUseInSlot(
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
export function minutesToKeep(roles: readonly RoleSpec[], mealType: MealType, ctx: Context): number {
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
export const CARRY_ROLE: RoleSpec = { role: "carry", categories: ["plant_protein", "dairy", "protein", "fat"], optional: true, minProtein: 7 };
/** A carried food must be a protein food, not nuts: at least this share of its calories from protein. */
export const CARRY_PROTEIN_SHARE = 0.18;

/**
 * Learned user preference in [-1, 1] for `food`: checks full name, short
 * name, label, and whole-word matches (so "oats" matches oatmeal/oats khichdi).
 */
export function foodPreferenceWeight(food: FoodTemplate, prefs?: Record<string, number>): number {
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

export function scoreFood(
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
export function limitShare(food: FoodTemplate, day: DayCoverage, ctx: Context): number {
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

export function limitPenalty(food: FoodTemplate, day: DayCoverage, ctx: Context): number {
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
export const isRich = (f: FoodTemplate) => (f.macrosPer100g.fat * 9) / Math.max(1, kcalPer100(f)) > 0.45;
export const isBright = (f: FoodTemplate) => f.profile.flavors.includes("sour") || f.profile.flavors.includes("fresh");
export const isCrisp = (t: Texture) => t === "crispy" || t === "crunchy";
export const isCreamySoft = (t: Texture) => t === "creamy" || t === "soft";
export const PREBIOTIC_TARGET_SCORE = 1.5;

/** What the day's foods so far already bring, estimated at normal servings. */

export const FIBER_PLENTY = 1.6;

/** Vitamins and minerals with a daily minimum: the ones a food can help a day reach. */
export const MICRO_KEYS: PlanNutrientKey[] = [
  "vitA", "vitD", "vitE", "vitK", "vitC", "thiamin", "riboflavin", "niacin", "pantothenic", "b6", "folate", "b12", "choline",
  "calcium", "iron", "magnesium", "phosphorus", "potassium", "zinc", "copper", "manganese", "selenium",
];
/** Combined low-GI preference so PCOS + acne applies the bonus/penalty once. */
export function prefersLowGi(
  req: Pick<NormalizedMealRequest, "lifestyleConditions" | "skinConcerns">,
): boolean {
  return Boolean(req.lifestyleConditions?.length) || skinFoodFocus(req.skinConcerns).lowGi;
}

export const MILK_PENALTY_EXEMPT_DIETS = new Set<DietaryPreference>(["vegetarian", "vegan", "jain"]);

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

export const SKIN_MICRO_KEYS: Record<SkinMicro, readonly PlanNutrientKey[]> = {
  zinc: ["zinc"],
  omega3: ["ala", "epa", "dha"],
  vitaminC: ["vitC"],
  vitaminA: ["vitA"],
  vitaminE: ["vitE"],
};

export function skinFocusMicroKeys(req: Pick<NormalizedMealRequest, "skinConcerns">): ReadonlySet<PlanNutrientKey> | undefined {
  const micros = skinFoodFocus(req.skinConcerns).boostMicros;
  if (micros.length === 0) return undefined;
  const out = new Set<PlanNutrientKey>();
  for (const m of micros) {
    for (const key of SKIN_MICRO_KEYS[m]) out.add(key);
  }
  return out;
}

/** A serving that gives this share of a nutrient's daily target is a good source of it. */
export const GOOD_SOURCE = 0.15;
/** Common shortfall nutrients for Indian vegetarian/Jain/vegan/eggetarian diets. */
export const INDIAN_VEG_FOCUS_DIETS = new Set<DietaryPreference>(["vegetarian", "jain", "vegan", "eggetarian"]);
export const INDIAN_VEG_FOCUS_MICROS = new Set<PlanNutrientKey>(["iron", "b12", "calcium", "vitD"]);
export const FOCUS_MICRO_WEIGHT = 2;
export const hasVegMicroFocus = (req: Pick<NormalizedMealRequest, "diet">) =>
  INDIAN_VEG_FOCUS_DIETS.has(req.diet);
export const hasMicroFocus = (req: Pick<NormalizedMealRequest, "diet" | "person" | "skinConcerns">) =>
  hasVegMicroFocus(req) || req.person?.menopauseStage !== undefined || (skinFocusMicroKeys(req)?.size ?? 0) > 0;

export function coverageOf(
  foods: readonly FoodTemplate[],
  targetKcal = 0,
  per1000Kcal = FIBER_PER_1000_KCAL
): DayCoverage {
  const nutrients = emptyNutrients();
  let prebioticGrams = 0;
  let distinctPrebiotic = 0;
  const seenPrebiotic = new Set<string>();
  for (const f of foods) {
    addPlanNutrientsInPlace(nutrients, foodNutrients(f), f.defaultGrams);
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
export function microGapsFilled(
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

export const VOLUME_ROLES = new Set<FoodRole>(["main_protein", "second_protein", "carb_base", "veg_side", "fruit"]);

export function qualityScore(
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

/**
 * Rules-based meal engine: builds a day or week of meals for the user's diet,
 * allergies, budget, goal and macro targets with no model. The same request
 * (and variant) always produces the same plan.
 */
import type { MealFeasibilityResult, MealPlanRequest } from "../../../../shared/api";
import { CITY_TIER_MULTIPLIER, type MacroNutrients } from "../../../../shared/domain";
import { cookSpec } from "../../../../shared/plans/cookTime";
import { foodMatchesPantry } from "../../../../shared/plans/pantry";
import type { DietPlan, DietaryPreference, PlanWeekDay } from "../../../../shared/plans";
import { addPlanNutrientsInPlace, emptyNutrients, PREBIOTIC_MIN_G, type PlanNutrientKey } from "../../../../shared/plans/nutrients";
import { adaptationStateForWeek, rampedFiberSolverBand, rampedPrebioticMinG } from "../../../../shared/plans/adaptation";
import type { EngineDeps } from "../../../../shared/planning/deps";
import type { FoodRole, MealType } from "./mealArchetypes";
import { calorieFloor } from "../../../../shared/nutrition/computeCalorieTarget";
import { weekdayHoldKcal } from "../../../../shared/nutrition/dayTargets";
import { isProbiotic, isSoy, isStaple, mainIngredients, regionFit, sharesIngredient, soyMeals } from "./mealEngineFoodFacts";
import { hash32, mulberry32, stableStringify } from "../../../../shared/planning/random";
import { baseFiberPer1000, kcalOf, shortfallOf, sumFoods, visibleFatLimit } from "./mealEngineNutrients";
import { BUDGET_LABEL, BUDGET_NAMES, CULINARY_LABEL, dayCost, dayNutrition, formatCurrency, planNotes, toPlanMeal } from "./mealEngineOutput";
import { cookOf, effectiveCostPer100g, foodNutrients, gramBounds, isAvoided, isBought, maxSoyMeals, normalizeMealRequest, nutrientTargetsFor } from "./mealEngineRequest";
import { MICRO_KEYS, TIER_RANK, TIME_SLACK, foodPreferenceWeight, handsOn, hasMicroFocus, poolFor, repeatsFreely, skinFocusMicroKeys, slotMinutes, weekBlocked } from "./mealEngineScoring";
import { chooseDay, fitsWith, startGrams } from "./mealEngineSelection";
import { QUICK_SWEEPS, SOLVER_SWEEPS, sizeMeals } from "./mealEngineSolver";
import { type Context, type DraftMeal, type Item, MAX_ATTEMPTS, MEAL_ENGINE_VERSION, type MealViolation, type NormalizedMealRequest, SEED_VERSION, TOLERANCE } from "./mealEngineTypes";
import { validateMeals } from "./mealEngineValidation";

export { fiberBand } from "../../../../shared/plans/nutrients";
export { isStaple, kcalPer100, mainIngredients, tasteOf } from "./mealEngineFoodFacts";
export { dayVisibleFat, visibleFatLimit } from "./mealEngineNutrients";
export { dailyBudgetInr, defaultMacros, effectiveBanditScoreDelta, effectiveCostPer100g, expandAvoidTerms, indianSeasonForMonth, isAvoided, normalizeMealRequest, nutrientTargetsFor } from "./mealEngineRequest";
export { MAX_WEEK_REPEATS, TIME_SLACK, milkSoftPenaltyFor, prefersLowGi, repeatsFreely } from "./mealEngineScoring";
export { areFoodsCompatible } from "./mealEngineSelection";
export { pieceGrams, solvePortions } from "./mealEngineSolver";
export type { SolverFood } from "./mealEngineSolver";
export { suggestRulesMealSwaps, swapPreferenceRule } from "./mealEngineSwaps";
export { MEAL_ENGINE_VERSION, TOLERANCE } from "./mealEngineTypes";
export type { MealViolation } from "./mealEngineTypes";
export { probioticPossible } from "./mealEngineValidation";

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
  // Fast mathematical lower bound: skip extra budget retries when even the cheapest
  // calories in the allowed pool cannot fit inside the daily budget (see ISSUE-0132).
  let budgetFeasible = true;
  if (req.dailyBudget !== undefined && ctx.pool.length > 0) {
    let minCostPerKcal = Infinity;
    for (const f of ctx.pool) {
      const kcal100 = (f.macrosPer100g.protein * 4) + (f.macrosPer100g.carbs * 4) + (f.macrosPer100g.fat * 9);
      if (kcal100 <= 0) continue;
      const ratio = effectiveCostPer100g(f, req) / kcal100;
      if (ratio < minCostPerKcal) minCostPerKcal = ratio;
    }
    if (Number.isFinite(minCostPerKcal) && minCostPerKcal * kcalOf(req.targets) > req.dailyBudget * (1 + TOLERANCE.budget)) {
      budgetFeasible = false;
    }
  }
  const needsMoreAttempts = () =>
    (best?.ruleBreaks ?? 0) > 0 ||
    (budgetFeasible && (best?.overBudget ?? 0) > 0) ||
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
      addPlanNutrientsInPlace(weeklyNutrients, foodNutrients(item.food), item.grams);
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

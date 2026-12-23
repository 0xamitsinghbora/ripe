/**
 * Meal swap generator and filter-chip acceptance rules for the rules-based meal engine.
 */
import type { MealSwapRequest } from "../../../../shared/api";
import { INDIAN_REGIONS } from "../../../../shared/domain";
import type { DietPlanMeal } from "../../../../shared/plans";
import { FIBER_PER_1000_KCAL } from "../../../../shared/plans/nutrients";
import { getFoodDatabaseForCulinary } from "../../../../shared/plans/regionalDatabases";
import type { EngineDeps } from "../../../../shared/planning/deps";
import { hash32, mulberry32, stableStringify } from "../../../../shared/planning/random";
import { daySlots } from "./mealArchetypes";
import { kcalOf, signature, sumFoods } from "./mealEngineNutrients";
import { planFood, toPlanMeal } from "./mealEngineOutput";
import { effectiveCostPer100g, normalizeMealRequest, nutrientTargetsFor } from "./mealEngineRequest";
import { handsOn, poolFor, slotMinutes, TIME_SLACK } from "./mealEngineScoring";
import { chooseMeal } from "./mealEngineSelection";
import { sizeMeals, SOLVER_SWEEPS } from "./mealEngineSolver";
import {
  MAX_SWAP_VARIANTS,
  SEED_VERSION,
  TOLERANCE,
  type Context,
  type Item,
  type NormalizedMealRequest,
} from "./mealEngineTypes";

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
    opts: {
      variants?: number;
      target?: typeof target;
      maxActive?: number;
      cachedCtx?: Context;
      trimOptionalForMaxActive?: number;
      allowDropVegForNoCook?: boolean;
    } = {},
  ): DietPlanMeal | undefined => {
    let ctx: Context;
    if (opts.cachedCtx) {
      ctx = opts.cachedCtx;
    } else {
      let pool = poolFor(catReq);
      if (opts.maxActive !== undefined) {
        const cap = opts.maxActive;
        pool = pool.filter((f) => handsOn([{ food: f }], catReq) <= cap);
      }
      ctx = { req: catReq, pool, avoid, targets: nutrientTargetsFor(catReq), weekday };
    }
    if (ctx.pool.length === 0) return undefined;
    const sizeTo = opts.target ?? target;
    for (let variant = 1; variant <= (opts.variants ?? MAX_SWAP_VARIANTS); variant++) {
      const rng = mulberry32(hash32(`${seed}:${SEED_VERSION}:swap:${category}:${variant}`));
      const chosen = chooseMeal(ctx, slotIndex, mealType, dayFoods, rng);
      if (!chosen) continue;
      let items = chosen.items;
      if (opts.trimOptionalForMaxActive !== undefined) {
        const cap = opts.trimOptionalForMaxActive;
        if (handsOn(items, catReq) > cap) {
          // Drop optional sides (e.g. a 10-min salad) when they alone push a quick meal over its cap.
          const trimmed = items.filter((it) => !it.optional);
          if (trimmed.length > 0 && handsOn(trimmed, catReq) <= cap) {
            items = trimmed;
          } else if (opts.allowDropVegForNoCook) {
            // For no-cook lunch/dinner swaps, also allow dropping a required veg side (e.g. 8-min Kachumber)
            // so quick protein+carb+curd bowls satisfy the <=10-min assembly cap (see ISSUE-0116).
            const noVeg = trimmed.filter((it) => it.role !== "veg_side" && it.role !== "second_protein");
            if (noVeg.length > 0 && handsOn(noVeg, catReq) <= cap) items = noVeg;
          }
        }
      }
      if (predicate && !predicate(items)) continue;
      const draft = sizeMeals([{ slotIndex, mealType, ...chosen, items, target: sizeTo }], null, SOLVER_SWEEPS, undefined, undefined, FIBER_PER_1000_KCAL, catReq.adaptationWeek).meals.at(0);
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
    const isTimeFiltered = request.preference === "no_cook" || request.preference === "quicker";
    const maxActive = request.preference === "no_cook"
      ? NO_COOK_MINUTES
      : request.preference === "quicker"
        ? (rule.req.time?.weekday ?? NO_COOK_MINUTES)
        : undefined;
    const basePool = poolFor(rule.req);
    const filteredPool = maxActive !== undefined
      ? basePool.filter((f) => handsOn([{ food: f }], rule.req) <= maxActive)
      : basePool;
    const cachedCtx: Context = { req: rule.req, pool: filteredPool, avoid, targets: nutrientTargetsFor(rule.req), weekday };
    const timePredicate = isTimeFiltered && maxActive !== undefined
      ? (items: Item[]) => {
          const active = handsOn(items, rule.req);
          if (active > maxActive) return false;
          if (request.preference === "quicker" && origActive !== undefined && active >= origActive) return false;
          return true;
        }
      : undefined;
    const names = new Set([meal.name.toLowerCase()]);
    const variants = request.preference === "no_cook" ? 24 : PREFERENCE_SWAP_VARIANTS;
    if (filteredPool.length === 0) return alternatives;
    // Each call skips meals already offered; a repeat name with other portions is skipped too.
    for (let tries = 0; tries < count * 2 && alternatives.length < count; tries++) {
      const found = tryCategory(rule.req, rule.category, timePredicate, false, rule.accept, {
        variants,
        target: ruleTarget,
        cachedCtx,
        trimOptionalForMaxActive: isTimeFiltered ? maxActive : undefined,
        allowDropVegForNoCook: isTimeFiltered,
      });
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
      time: { weekday: NO_COOK_MINUTES, weekend: NO_COOK_MINUTES },
    };
    const lazy =
      tryCategory(lazyReq, "lazy_backup", (items) => handsOn(items, lazyReq) <= NO_COOK_MINUTES, true) ??
      tryCategory(lazyReq, "lazy_backup", (items) => handsOn(items, lazyReq) <= NO_COOK_MINUTES, false);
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
      swapCategory: (altMeal.minutes?.active ?? 15) <= NO_COOK_MINUTES ? "lazy_backup" : "same_groceries",
    });
  }
  return alternatives;
}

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

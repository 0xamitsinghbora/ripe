/**
 * Food compatibility rules and seeded role-based meal/day selection.
 */
import type { Goal } from "../../../../shared/domain";
import { foodMatchesPantry } from "../../../../shared/plans/pantry";
import { adaptationStateForWeek, rampedMealProteinSpread } from "../../../../shared/plans/adaptation";
import type { FoodTemplate } from "../../../../shared/plans/regionalDatabases";
import { daySlots, MEAL_ARCHETYPES, type FoodRole, type MealArchetype, type MealType } from "./mealArchetypes";
import { clamp } from "../../../../shared/math";
import { isMeatFood, isOil, isOtherRegionsOil, isProbiotic, isSoy, isStaple, kcalPer100, sharesIngredient, tasteOf } from "./mealEngineFoodFacts";
import { pickTopK, weightedPick, type Rng } from "../../../../shared/planning/random";
import { effectiveFiberPer1000, kcalOf, mealTarget } from "./mealEngineNutrients";
import { cookOf, gramBounds, isAvoided, isBought, maxSoyMeals } from "./mealEngineRequest";
import { CARRY_PROTEIN_SHARE, CARRY_ROLE, LIMIT_PICK, SCORE_WEIGHTS, TIME_SLACK, antiCravingSlotIndex, canUseInSlot, coverageOf, handsOn, isPortable, limitShare, minutesToKeep, scoreFood, slotMinutes, weekBlocked, weekNeighborBlocked } from "./mealEngineScoring";
import { GRAM_STEP } from "./mealEngineSolver";
import type { Context, DraftMeal, Item } from "./mealEngineTypes";

// --- Choosing foods ---------------------------------------------------------------------

export const STANDALONE_ONE_POT = /\b(?:khichdi|curd rice|dahi poha)\b/i;
export const CHAAT_DISH = /\bchaat\b/i;
export const CURRY_OR_GRAVY = /\b(?:sambar|rasam|curry|jhol|rajma|chole|kadhi|korma|gravy|masala)\b/i;
export const NOT_CURRY_GRAVY = /\b(?:khichdi|poha|upma|oats|roti|paratha|thepla|chilla|dosa|idli|rice|paneer tikka|soy nuts)\b/i;
export const SABZI_DISH = /\b(?:sabzi|saag)\b/i;
export const BREAKFAST_TIFFIN_OR_SIDE = /\b(?:idli|dosa|upma|thepla|poha|dhokla|shakarkandi|sweet potato|kanji)\b/i;

export const isStandaloneOnePot = (f: FoodTemplate) => STANDALONE_ONE_POT.test(f.name);
export const isChaat = (f: FoodTemplate) => CHAAT_DISH.test(f.name);
export const isCurryOrGravy = (f: FoodTemplate) => CURRY_OR_GRAVY.test(f.name) && !NOT_CURRY_GRAVY.test(f.name);
export const isSabzi = (f: FoodTemplate) => SABZI_DISH.test(`${f.name} ${f.label}`);
export const isBreakfastTiffinOrSide = (f: FoodTemplate) => BREAKFAST_TIFFIN_OR_SIDE.test(f.name);

export function hasDisjointRegions(a: FoodTemplate, b: FoodTemplate): boolean {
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
export function fitsWith(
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
export const VEG_START: Record<Goal, number> = { lose: 1.5, maintain: 1, gain: 0.8 };

export function startGrams(food: FoodTemplate, role: FoodRole, bounds: [number, number], goal: Goal): number {
  const grams = role === "veg_side" ? food.defaultGrams * VEG_START[goal] : food.defaultGrams;
  return clamp(Math.round(grams / GRAM_STEP) * GRAM_STEP, ...bounds);
}

export function fillRoles(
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
export const LEGUME_FIBER_SHARE = 0.5;
export const LEGUME_WEIGHT_WHEN_FULL = 0.25;

export function chooseMeal(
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

export function chooseDay(ctx: Context, rng: Rng): { meals: DraftMeal[]; missing: MealType[] } {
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

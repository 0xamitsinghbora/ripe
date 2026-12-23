/**
 * Weighted least-squares portion solver and piece-size rounding for planned meals.
 */
import type { MacroNutrients } from "../../../../shared/domain";
import { FIBER_PER_1000_KCAL, FOOD_SODIUM_MAX_MG, type NutrientTargets } from "../../../../shared/plans/nutrients";
import { adaptationStateForWeek, rampedFiberBand, rampedFiberSolverBand, rampedMealProteinSpread, type AdaptationWeek } from "../../../../shared/plans/adaptation";
import { type FoodTemplate, INDIAN_FOOD_DATABASE } from "../../../../shared/plans/regionalDatabases";
import { foodUnit } from "../../../../shared/food/foodUnits";
import { clamp } from "../../../../shared/math";
import { isOil, kcalPer100 } from "./mealEngineFoodFacts";
import { kcalOf, mealProteinCap, sfaLimit, visibleFatPer100g } from "./mealEngineNutrients";
import { foodNutrients } from "./mealEngineRequest";
import { AIM, type DraftMeal, type Item, TOLERANCE } from "./mealEngineTypes";
import { VISIBLE_FAT_SLACK } from "./mealEngineValidation";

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
export const PROTEIN_AIM = 1.03;
/** Each meal's own target, next to the day's (weight 1): keeps meals near their share. */
export const MEAL_GROUP_WEIGHT = 0.25;
export const SOLVER_SWEEPS = 50;
/** The improvement pass compares many swaps: a rougher solve is enough to rank them. */
export const QUICK_SWEEPS = 20;
export const REPAIR_STEPS = 20;
export const GRAM_STEP = 5;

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

export type SolverGroup = {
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
export const LIMIT_ROWS = ["sfa", "sodium", "calcium", "cholesterol", "omega6", "visibleFat"] as const;

/**
 * Fibre is a hard rule and macros aren't: leaving its band costs more than
 * missing the calories by the same share, so an infeasible macro target never
 * pushes fibre out of it.
 */
export const FIBER_WEIGHT = (4 * MACRO_WEIGHTS.kcal) / AIM.kcal ** 2;
/** Aim inside the fibre band, so rounding to 5 g doesn't tip the day out of it. */
export const FIBER_MARGIN = 0.05;
/** Protein, carbs, fat, kcal, fibre, then LIMIT_ROWS, then the protein cap. */
export const METRICS = 5 + LIMIT_ROWS.length + 1;
export const PROTEIN_CAP_ROW = METRICS - 1;

/**
 * The least-squares system, stored sparsely: one row per group and metric
 * (protein, carbs, fat, kcal, fibre, LIMIT_ROWS, protein cap), and for each food only
 * the rows it is in (its meal's and the day's). Fibre and limit rows are
 * bands: no error inside them (limits have no floor).
 */
export type System = {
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

export function buildSystem(foods: SolverFood[], groups: SolverGroup[], tightFat = false): System {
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
export function residuals(sys: System, grams: number[]): Float64Array {
  const res = new Float64Array(sys.weights.length).fill(-1);
  for (let i = 0; i < grams.length; i++) {
    const rows = sys.rowsOf[i];
    const coefs = sys.coefsOf[i];
    for (let k = 0; k < rows.length; k++) res[rows[k]] += coefs[k] * grams[i];
  }
  return res;
}

/** The error a row counts: its residual, or for a band row the distance outside the band. */
export function errorOf(sys: System, r: number, residual: number): number {
  if (!sys.band[r]) return residual;
  if (residual < 0) return sys.noFloor[r] ? 0 : residual;
  return residual > sys.slack[r] ? residual - sys.slack[r] : 0;
}

export function objectiveOf(sys: System, res: Float64Array): number {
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

export const INDIAN_FOODS = new Set<FoodTemplate>(INDIAN_FOOD_DATABASE);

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
export function pieceBounds(bounds: [number, number], piece: number): [number, number] | undefined {
  const min = Math.max(piece, Math.ceil(bounds[0] / piece) * piece);
  const max = Math.floor(bounds[1] / piece) * piece;
  return min <= max ? [min, max] : undefined;
}

export function toSolverFood(item: Item): SolverFood {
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
export function sizeMeals(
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

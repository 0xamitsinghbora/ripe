/**
 * Pure helper functions for food matching, portion anchoring, nutrition label
 * parsing, photo quality checks, and gut-health scoring.
 */
import type { PersonalContext } from "../../../shared/api";
import type { MealItemInput } from "../../../shared/domain";
import { fnv1a32, normalizeName, round1 } from "../../../shared/math";
import { KJ_PER_KCAL, type NutritionLabel } from "../../../shared/nutritionLabel";
import buildPlanMealItemInput from "../../../shared/nutrition/buildPlanMealItemInput";
import macrosToKcal from "../../../shared/nutrition/macrosToKcal";
import { findPlanFoodByName } from "../../../shared/plans/regionalDatabases";
import type { IndiaFood } from "../food/india/types";
import parseDescription, { type DetectedItem } from "../food/meal/parseDescription";
import type { Box } from "../food/meal/photoPortions";

export type Detected = DetectedItem & { id?: string; confidence?: number; box?: Box; unsure?: true };

/** Past these, a photo's first answer gets a second look (see `photoProblems`). */
export const PHOTO_CHECKS = { itemGrams: 800, mealKcal: 2500, confidence: 0.45 } as const;

/** A meal item with the photo box of the food it came from. */
export function withBox(input: MealItemInput, item: Detected): MealItemInput {
  return item.box ? { ...input, box: item.box } : input;
}

/** ml per measure from the user's containers (the first of each kind), for the text parser. */
export function containerMeasures(personal: PersonalContext | undefined): Record<string, number> {
  const measures: Record<string, number> = {};
  for (const container of personal?.containers ?? []) measures[container.kind] ??= container.ml;
  return measures;
}

/** Default grams for a food with no weight from the model. */
export function entryDefault(name: string): number {
  return parseDescription(name).items[0]?.grams ?? 100;
}

/** Household units INDB servings come in that can be counted on a plate. */
export const COUNTABLE_UNITS = /^(chapati|roti|parantha|paratha|poori|puri|idli|dosa|vada|piece|slice|egg|biscuit|cookie|cutlet|samosa|ladoo|kachori|pakora|uttapam|sandwich|roll|tikki|bhatura|naan)$/i;

/** Canonical piece weights overriding outlier INDB mini-servings (e.g. 25 g mini idli). */
export const CANONICAL_PIECE_GRAMS: Record<string, number> = {
  "indb:ASC144": 40,
};

/** Grams of one piece of a food, where INDB serves it by a countable unit. */
export function countableServing(food: IndiaFood): number | undefined {
  if (food.id in CANONICAL_PIECE_GRAMS) return CANONICAL_PIECE_GRAMS[food.id];
  return food.servingUnit && food.servingGrams && COUNTABLE_UNITS.test(food.servingUnit) ? food.servingGrams : undefined;
}

/**
 * The Indian food list the photo model picks from: one line per food, with a
 * countable serving's weight where INDB gives one ("1 idli = 25 g"), which
 * anchors the model's portion estimate. Bowl and plate servings are left out:
 * INDB's vary too much to help.
 */
export function photoCatalog(foods: IndiaFood[]): string {
  return foods
    .map((f) => {
      const piece = countableServing(f);
      const serving = piece ? ` (1 ${String(f.servingUnit)} = ${String(piece)} g)` : "";
      return `${f.id} | ${f.name}${serving}`;
    })
    .join("\n");
}

/** A plan food at `grams`, with the plan's measured nutrients. */
export function planItem(name: string, per100g: { protein: number; fat: number; carbs: number }, grams: number): MealItemInput {
  const f = grams / 100;
  return buildPlanMealItemInput(
    { name, grams, macros: { protein: per100g.protein * f, fat: per100g.fat * f, carbs: per100g.carbs * f } },
    `plan:${normalizeName(name)}`
  );
}

export function nonNegNum(value: unknown): number | undefined {
  const n = typeof value === "number" ? value : typeof value === "string" ? parseFloat(value) : NaN;
  return Number.isFinite(n) && n >= 0 ? n : undefined;
}

export function readAiNutritionLabel(
  raw: unknown,
  fallbackName: string
): { productName: string; count: number; label: NutritionLabel } | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  const basis = r.basis === "per_serving" ? "per_serving" : "per_100g";
  const rawServing = num(r.servingGrams);
  const servingGrams = rawServing > 0 && rawServing <= 2000 ? rawServing : undefined;
  const rawCount = num(r.count);
  const count = rawCount > 0 && rawCount <= 20 ? rawCount : 1;
  const productName =
    (typeof r.productName === "string" && r.productName.trim()) || fallbackName.trim() || "Packaged Food";

  const effectiveServing = basis === "per_serving" ? (servingGrams ?? 100) : servingGrams;
  const scale = basis === "per_serving" && effectiveServing ? 100 / effectiveServing : 1;

  const protein = (nonNegNum(r.proteinG) ?? 0) * scale;
  const carbs = (nonNegNum(r.carbsG) ?? 0) * scale;
  const fat = (nonNegNum(r.fatG) ?? 0) * scale;
  const rawKcal = nonNegNum(r.energyKcal);
  const fromMacros = macrosToKcal({ protein, carbs, fat });
  let kcal = rawKcal !== undefined ? rawKcal * scale : fromMacros;
  if (fromMacros > 0 && Math.abs(kcal / fromMacros - KJ_PER_KCAL) < 0.6) kcal /= KJ_PER_KCAL;

  if (kcal <= 0 || kcal > 950 || protein + carbs + fat > 105) return undefined;

  const opt = (key: string) => {
    const v = nonNegNum(r[key]);
    return v !== undefined ? round1(v * scale) : undefined;
  };
  const sugar = opt("sugarG");
  const addedSugar = opt("addedSugarG");
  const fiber = opt("fiberG");
  const saturatedFat = opt("saturatedFatG");
  const transFat = opt("transFatG");
  const cholesterolMg = opt("cholesterolMg");
  const sodiumMg = opt("sodiumMg");

  return {
    productName,
    count,
    label: {
      ...(effectiveServing ? { servingGrams: round1(effectiveServing) } : {}),
      per100g: {
        kcal: Math.round(kcal),
        protein: round1(protein),
        carbs: round1(carbs),
        fat: round1(fat),
        ...(sugar !== undefined ? { sugar } : {}),
        ...(addedSugar !== undefined ? { addedSugar } : {}),
        ...(fiber !== undefined ? { fiber } : {}),
        ...(saturatedFat !== undefined ? { saturatedFat } : {}),
        ...(transFat !== undefined ? { transFat } : {}),
        ...(cholesterolMg !== undefined ? { cholesterolMg } : {}),
        ...(sodiumMg !== undefined ? { sodiumMg } : {}),
      },
    },
  };
}

export function applyScaleToDetected<T extends { grams: number; pieces?: number; estimated?: boolean; unsure?: true; portion?: unknown }>(
  detected: T[],
  scaleGramsTotal: number
): T[] {
  if (detected.length === 0) return detected;
  if (detected.length === 1) {
    const { pieces: _p, unsure: _u, portion: _po, ...rest } = detected[0];
    return [{ ...rest, grams: scaleGramsTotal, estimated: false } as T];
  }
  const total = detected.reduce((sum, item) => sum + item.grams, 0);
  if (total <= 0) return detected;
  const needsRescale = Math.abs(total - scaleGramsTotal) / scaleGramsTotal > 0.1;
  const ratio = needsRescale ? scaleGramsTotal / total : 1;
  return detected.map((item) => {
    const { pieces: _p, unsure: _u, portion: _po, ...rest } = item;
    return {
      ...rest,
      grams: Math.max(1, Math.round(item.grams * ratio)),
      estimated: false,
    } as T;
  });
}

export function num(value: unknown): number {
  const n = typeof value === "number" ? value : typeof value === "string" ? parseFloat(value) : NaN;
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export function itemKcal(item: MealItemInput): number {
  return (item.grams * item.macrosPer100g.calories) / 100;
}

/** Sanity checks on a photo's resolved foods; each failure is a reason for a second look. */
export function photoProblems(
  items: MealItemInput[],
  unmatched: string[],
  confidence: number,
  hasScale = false
): string[] {
  const problems: string[] = [];
  if (!hasScale) {
    const heavy = items.filter((item) => item.grams > PHOTO_CHECKS.itemGrams);
    if (heavy.length > 0) problems.push(`${heavy.map((item) => item.name).join(", ")} weighs over ${PHOTO_CHECKS.itemGrams} g`);
  }
  const kcal = items.reduce((sum, item) => sum + itemKcal(item), 0);
  if (kcal > PHOTO_CHECKS.mealKcal) problems.push(`the meal comes to about ${Math.round(kcal)} kcal`);
  // Only re-run the full vision call when half or more of the meal failed to match;
  // single unmatched sides and clamped portions stand with their UI review flags.
  if (unmatched.length > 0 && (items.length === 0 || unmatched.length >= items.length)) {
    problems.push(`${unmatched.join(", ")} matched no food in the tables (use a more common name)`);
  }
  if (confidence < PHOTO_CHECKS.confidence) problems.push(`the first look was unsure (confidence ${confidence.toFixed(2)})`);
  return problems;
}

export const PROBIOTIC_FOOD_RE = /\b(curd|dahi|yogurt|yoghurt|kefir|buttermilk|chaas|lassi|kimchi|kanji|neeragaram|sauerkraut)\b/i;
export const PREBIOTIC_FOOD_RE = /\b(dal|daal|lentil|chana|rajma|chickpea|moong|oats|oatmeal|onion|garlic|banana|barley|flax|apple|beans?)\b/i;

/** Deterministic gut-health summary across resolved meal items. */
export function computeMealGutHealth(items: readonly MealItemInput[]): {
  prebioticScore: number;
  probioticCfuTier: number;
} {
  let prebioticScore = 0;
  let probioticCfuTier = 0;
  const seenPrebiotic = new Set<string>();
  for (const item of items) {
    const name = item.name.toLowerCase();
    const tpl = findPlanFoodByName(item.name, { labels: true });
    const hasProbiotic = tpl ? tpl.profile.gut.includes("probiotic") : PROBIOTIC_FOOD_RE.test(name);
    const hasPrebiotic = tpl ? tpl.profile.gut.includes("prebiotic") : PREBIOTIC_FOOD_RE.test(name);
    if (hasProbiotic) {
      probioticCfuTier = Math.max(probioticCfuTier, /\b(curd|dahi|yogurt|yoghurt|kefir|kimchi|kanji|neeragaram)\b/i.test(name) ? 2 : 1);
    }
    if (hasPrebiotic && !seenPrebiotic.has(name)) {
      seenPrebiotic.add(name);
      prebioticScore += 1;
    }
  }
  const totalFiber = items.reduce((s, it) => {
    const f = it.microsPer100g.fiber;
    return s + (f * it.grams) / 100;
  }, 0);
  if (totalFiber >= 5) prebioticScore += 0.5;
  return {
    prebioticScore: round1(prebioticScore),
    probioticCfuTier,
  };
}

export function containersHashOf(personal?: PersonalContext): number {
  return fnv1a32(
    JSON.stringify(
      (personal?.containers ?? [])
        .map((c) => ({ n: normalizeName(c.name), k: c.kind, m: Math.round(c.ml) }))
        .sort((a, b) => a.n.localeCompare(b.n)),
    ),
  );
}


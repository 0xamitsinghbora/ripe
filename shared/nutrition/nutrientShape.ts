import type { Macros, Micros, Nutrients } from "../domain";

type Category = keyof Nutrients;

/** Every field of `Nutrients`, by category, in display order. */
const NUTRIENT_KEYS: { [C in Category]: (keyof Nutrients[C])[] } = {
  carbs: [
    "total",
    "net",
    "fiber",
    "sugar",
    "starch",
    "sucrose",
    "glucose",
    "fructose",
    "lactose",
    "maltose",
    "galactose",
    "solubleFiber",
    "insolubleFiber",
    "resistantStarch",
    "betaGlucan",
  ],
  fats: ["total", "saturated", "monounsaturated", "polyunsaturated", "trans", "cholesterol", "omega6", "ala", "epa", "dha"],
  protein: [
    "total",
    "histidine",
    "isoleucine",
    "leucine",
    "lysine",
    "methionine",
    "cystine",
    "phenylalanine",
    "tyrosine",
    "threonine",
    "tryptophan",
    "valine",
  ],
  vitamins: ["a", "b1", "b2", "b3", "b5", "b6", "b7", "b9", "b12", "c", "d", "e", "k", "choline"],
  minerals: [
    "sodium",
    "potassium",
    "magnesium",
    "calcium",
    "iron",
    "zinc",
    "phosphorus",
    "copper",
    "manganese",
    "selenium",
    "iodine",
    "chromium",
    "molybdenum",
    "chloride",
    "fluoride",
  ],
  other: ["water", "caffeine", "alcohol"],
};

/**
 * Fields that may be absent: no source measured them. Absent means "no data",
 * not 0, so sums keep it apart: a total has a value once any part has one.
 */
const OPTIONAL_KEYS: { [C in Category]?: (keyof Nutrients[C])[] } = {
  minerals: ["chromium", "molybdenum", "chloride", "fluoride"],
};

/** Whether `key` of `category` may be absent (see `OPTIONAL_KEYS`). */
export function isOptionalNutrient(category: Category, key: string): boolean {
  return (OPTIONAL_KEYS[category] as string[] | undefined)?.includes(key) ?? false;
}

const CATEGORIES = Object.keys(NUTRIENT_KEYS) as Category[];

type Loose = Record<string, Record<string, number | undefined> | undefined>;

/**
 * Builds a `Nutrients` with each field from `value(category, key)`. An
 * optional field whose value is undefined is left out.
 */
function mapNutrients(value: (category: Category, key: string) => number | undefined): Nutrients {
  const out: Record<string, Record<string, number>> = {};
  for (const category of CATEGORIES) {
    const fields: Record<string, number> = {};
    for (const key of NUTRIENT_KEYS[category] as string[]) {
      const v = value(category, key);
      if (v !== undefined) fields[key] = v;
      else if (!isOptionalNutrient(category, key)) fields[key] = 0;
    }
    out[category] = fields;
  }
  return out as unknown as Nutrients;
}

function measured(value: number | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/** A `Nutrients` of all zeros; optional fields absent ("no data"). */
export function emptyNutrients(): Nutrients {
  return mapNutrients((c, k) => (isOptionalNutrient(c, k) ? undefined : 0));
}

/**
 * `n` with every amount multiplied by `factor`. Missing or non-finite fields
 * count as 0, except optional ones, which stay absent.
 */
export function scaleNutrients(n: Nutrients, factor: number): Nutrients {
  const loose = n as unknown as Loose;
  return mapNutrients((c, k) => {
    const v = loose[c]?.[k];
    if (isOptionalNutrient(c, k)) return measured(v) ? v * factor : undefined;
    return finite(v) * factor;
  });
}

/**
 * `a + b * factor`, field by field. Missing or non-finite fields count as 0;
 * an optional field is absent only when both sides lack it.
 */
export function addNutrients(a: Nutrients, b: Nutrients, factor = 1): Nutrients {
  const la = a as unknown as Loose;
  const lb = b as unknown as Loose;
  return mapNutrients((c, k) => {
    const va = la[c]?.[k];
    const vb = lb[c]?.[k];
    if (isOptionalNutrient(c, k) && !measured(va) && !measured(vb)) return undefined;
    return finite(va) + finite(vb) * factor;
  });
}

function finite(value: number | undefined): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

export function zeroMacros(): Macros {
  return { calories: 0, protein: 0, fat: 0, carbs: 0 };
}

export function addScaledMacros(acc: Macros, value: Partial<Macros> | undefined, factor = 1): Macros {
  return {
    calories: acc.calories + (value?.calories ?? 0) * factor,
    protein: acc.protein + (value?.protein ?? 0) * factor,
    fat: acc.fat + (value?.fat ?? 0) * factor,
    carbs: acc.carbs + (value?.carbs ?? 0) * factor,
  };
}

export function zeroMicros(): Micros {
  return { score: 0, fiber: 0, sugar: 0, sodium: 0 };
}

export function addScaledMicros(acc: Micros, value: Partial<Micros> | undefined, factor = 1): Micros {
  return {
    score: acc.score + (value?.score ?? 0) * factor,
    fiber: acc.fiber + (value?.fiber ?? 0) * factor,
    sugar: acc.sugar + (value?.sugar ?? 0) * factor,
    sodium: acc.sodium + (value?.sodium ?? 0) * factor,
  };
}

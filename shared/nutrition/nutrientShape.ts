import type { Nutrients } from "../domain";
import { AMINO_KEYS, estimateAmino } from "./estimateAminoAcids";

type Category = keyof Nutrients;

/** Every field of `Nutrients`, by category, in display order. */
export const NUTRIENT_KEYS: { [C in Category]: (keyof Nutrients[C])[] } = {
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
  minerals: ["sodium", "potassium", "magnesium", "calcium", "iron", "zinc", "phosphorus", "copper", "manganese", "selenium", "iodine"],
  other: ["water", "caffeine", "alcohol"],
};

const CATEGORIES = Object.keys(NUTRIENT_KEYS) as Category[];

type Loose = Record<string, Record<string, number | undefined> | undefined>;

/** Builds a `Nutrients` with each field from `value(category, key)`. */
function mapNutrients(value: (category: Category, key: string) => number): Nutrients {
  const out: Record<string, Record<string, number>> = {};
  for (const category of CATEGORIES) {
    const fields: Record<string, number> = {};
    for (const key of NUTRIENT_KEYS[category] as string[]) fields[key] = value(category, key);
    out[category] = fields;
  }
  return out as unknown as Nutrients;
}

/** A `Nutrients` of all zeros. */
export function emptyNutrients(): Nutrients {
  return mapNutrients(() => 0);
}

/** `n` with every amount multiplied by `factor`. Missing or non-finite fields count as 0. */
export function scaleNutrients(n: Nutrients, factor: number): Nutrients {
  const loose = n as unknown as Loose;
  return mapNutrients((c, k) => finite(loose[c]?.[k]) * factor);
}

/** `a + b * factor`, field by field. Missing or non-finite fields count as 0. */
export function addNutrients(a: Nutrients, b: Nutrients, factor = 1): Nutrients {
  const la = a as unknown as Loose;
  const lb = b as unknown as Loose;
  return mapNutrients((c, k) => finite(la[c]?.[k]) + finite(lb[c]?.[k]) * factor);
}

/**
 * Whether `n` lacks any current field: logged items are stored as JSON, and
 * those saved before a field was added don't have it.
 */
export function isIncomplete(n: Nutrients): boolean {
  const loose = n as unknown as Loose;
  return CATEGORIES.some((c) => (NUTRIENT_KEYS[c] as string[]).some((k) => loose[c]?.[k] === undefined));
}

/**
 * `n` with every missing field filled: amino acids estimated from protein
 * (as for foods with none measured), anything else 0, since nothing on a
 * saved item says what it held. Returns `n` itself when nothing is missing.
 */
export function completeNutrients(n: Nutrients): Nutrients {
  if (!isIncomplete(n)) return n;
  const loose = n as unknown as Loose;
  const filled = mapNutrients((c, k) => finite(loose[c]?.[k]));
  // Amino acids the item never had are estimated from its protein.
  for (const key of AMINO_KEYS) {
    if (loose.protein?.[key] === undefined) filled.protein[key] = estimateAmino(key, filled.protein.total);
  }
  return filled;
}

function finite(value: number | undefined): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

import { isLearnedUnit, type ItemPortion, type LearnedUnit } from "../../../../shared/domain";
import {
  DEFAULT_PORTION_GRAMS,
  densityOf,
  itemToGrams,
  measureToGrams,
  SIZE_MULTIPLIER,
} from "./portionPriors";

/**
 * Parses a free-text meal description into items with gram weights.
 *
 * This replaces the LLM text-detection step. It is a grammar of quantities,
 * measures and portion priors rather than a model, which means it is fast,
 * offline, deterministic, and wrong in predictable ways instead of confidently
 * wrong in unpredictable ones.
 *
 * Handles: "200g chicken breast", "two slices of toast with avocado",
 * "1 1/2 cups of cooked rice", "a large banana", "3 eggs".
 */

export type DetectedItem = {
  /** Food name, used as the FDC database search query. */
  name: string;
  /** Estimated weight in grams. */
  grams: number;
  /**
   * How many pieces were named ("2 roti", "a large dosa" = 1.5), when the
   * weight comes from a per-piece guess rather than grams or a measure. Lets
   * the resolver use the food table's own piece weight instead.
   */
  pieces?: number;
  /** How it was cooked ("fried", "boiled"), when the photo model said; steers the FDC lookup. */
  preparation?: string;
  /**
   * True when the amount is a guess: no number, weight or measure was given
   * ("oats", "dal"). A user's usual portion of the food may replace it.
   */
  estimated?: boolean;
  /** Measured in a household vessel at a standard or learned size (ISS-058). */
  portion?: ItemPortion;
};

export type ParseOptions = {
  /**
   * The user's own containers, ml per measure ("katori" → 180). A measure
   * found here weighs ml × the food's density instead of the generic prior.
   */
  containers?: Partial<Record<string, number>>;
  /** The user's vessels against the standard size, learned from their edits (ISS-058). */
  unitScale?: Partial<Record<LearnedUnit, number>>;
};

export type DetectedMeal = {
  mealName: string;
  items: DetectedItem[];
};

const MIN_GRAMS = 1;
const MAX_GRAMS = 1500;

/** Grams per unit for explicit mass/volume units. Volume assumes 1 g/ml. */
const MASS_UNITS: Record<string, number> = {
  g: 1,
  gm: 1,
  gr: 1,
  gram: 1,
  grams: 1,
  gramme: 1,
  grammes: 1,
  kg: 1000,
  kilo: 1000,
  kilos: 1000,
  kilogram: 1000,
  kilograms: 1000,
  oz: 28.349523125,
  ounce: 28.349523125,
  ounces: 28.349523125,
  lb: 453.59237,
  lbs: 453.59237,
  pound: 453.59237,
  pounds: 453.59237,
  ml: 1,
  milliliter: 1,
  milliliters: 1,
  millilitre: 1,
  millilitres: 1,
  l: 1000,
  liter: 1000,
  liters: 1000,
  litre: 1000,
  litres: 1000,
};

/** Household measure aliases mapped to their canonical name. */
const MEASURE_ALIASES: Record<string, string> = {
  cup: "cup",
  cups: "cup",
  tbsp: "tablespoon",
  tbs: "tablespoon",
  tablespoon: "tablespoon",
  tablespoons: "tablespoon",
  tsp: "teaspoon",
  teaspoon: "teaspoon",
  teaspoons: "teaspoon",
  slice: "slice",
  slices: "slice",
  piece: "piece",
  pieces: "piece",
  pcs: "piece",
  serving: "serving",
  servings: "serving",
  handful: "handful",
  handfuls: "handful",
  scoop: "scoop",
  scoops: "scoop",
  bowl: "bowl",
  bowls: "bowl",
  // The small steel bowl Indian homes serve dal and sabzi in.
  katori: "katori",
  katoris: "katori",
  plate: "plate",
  plates: "plate",
  glass: "glass",
  glasses: "glass",
  mug: "mug",
  mugs: "mug",
  can: "can",
  cans: "can",
  bottle: "bottle",
  bottles: "bottle",
  clove: "clove",
  cloves: "clove",
  strip: "strip",
  strips: "strip",
  fillet: "fillet",
  fillets: "fillet",
  breast: "breast",
  breasts: "breast",
  patty: "patty",
  patties: "patty",
  square: "square",
  squares: "square",
  stick: "stick",
  sticks: "stick",
  sheet: "sheet",
  sheets: "sheet",
};

const NUMBER_WORDS: Record<string, number> = {
  a: 1,
  an: 1,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  fifteen: 15,
  twenty: 20,
  half: 0.5,
  quarter: 0.25,
  couple: 2,
  few: 3,
  several: 3,
  dozen: 12,
};

/** Words carrying no food meaning, dropped from the item name. */
const FILLER_WORDS = new Set([
  "of",
  "some",
  "the",
  // Articles are consumed as a quantity when they lead a segment ("a banana");
  // anywhere else they're noise ("half an avocado").
  "a",
  "an",
  "my",
  "fresh",
  "raw",
  "whole",
  "ate",
  "had",
  "i",
  "for",
  "breakfast",
  "lunch",
  "dinner",
  "snack",
]);

/**
 * Multi-word food names containing a separator word. Protected before splitting
 * so "macaroni and cheese" doesn't become "macaroni" plus "cheese".
 */
const PROTECTED_PHRASES = [
  "macaroni and cheese",
  "mac and cheese",
  "fish and chips",
  "peanut butter and jelly",
  "bacon and eggs",
  "beans and rice",
  "rice and beans",
  "chicken and rice",
  "sweet and sour",
  "salt and pepper",
  "oil and vinegar",
  "cookies and cream",
];

/**
 * Everyday Indian combos no food table has under the combo name ("rajma
 * chawal"), so a search lands on one wrong row. Each splits into its parts at
 * one usual serving; a quantity scales the whole plate.
 */
const RICE_COMBOS: Record<string, string> = {
  rajma: "1 katori rajma",
  dal: "1 katori dal",
  daal: "1 katori dal",
  kadhi: "1 katori kadhi",
  chole: "1 katori chole",
  chana: "1 katori chole",
  sambar: "1 katori sambar",
};
const COMBOS: Partial<Record<string, string[]>> = {
  ...Object.fromEntries(
    Object.entries(RICE_COMBOS).flatMap(([curry, part]) =>
      ["chawal", "rice"].map((rice) => [`${curry} ${rice}`, [part, "1 cup rice"]])
    )
  ),
  "sambar sadam": ["1 katori sambar", "1 cup rice"],
  "chole bhature": ["1 katori chole", "2 bhatura"],
  "chole bhatura": ["1 katori chole", "2 bhatura"],
  "chana bhatura": ["1 katori chole", "2 bhatura"],
  "dal roti": ["1 katori dal", "2 roti"],
  "dal chapati": ["1 katori dal", "2 roti"],
  "idli sambar": ["2 idli", "1 katori sambar"],
  "puri bhaji": ["3 puri", "1 katori aloo sabzi"],
  "poori bhaji": ["3 puri", "1 katori aloo sabzi"],
  "puri sabzi": ["3 puri", "1 katori aloo sabzi"],
  "poori sabzi": ["3 puri", "1 katori aloo sabzi"],
};

const UNICODE_FRACTIONS: Record<string, string> = {
  "½": "1/2",
  "⅓": "1/3",
  "⅔": "2/3",
  "¼": "1/4",
  "¾": "3/4",
  "⅛": "1/8",
};

const SEGMENT_SPLIT = /,|;|\+|&|\band\b|\bwith\b|\bplus\b|\balso\b|\n/;

function normalize(text: string): string {
  let result = text.toLowerCase();
  for (const [glyph, replacement] of Object.entries(UNICODE_FRACTIONS)) {
    result = result.split(glyph).join(` ${replacement}`);
  }
  return result.replace(/\s+/g, " ").trim();
}

/** Splits on separators while keeping known multi-word food names intact. */
function splitSegments(text: string): string[] {
  let guarded = text;
  PROTECTED_PHRASES.forEach((phrase, index) => {
    guarded = guarded.split(phrase).join(`\u0000${index.toString()}\u0000`);
  });

  return guarded
    .split(SEGMENT_SPLIT)
    .map((segment) => {
      let restored = segment;
      PROTECTED_PHRASES.forEach((phrase, index) => {
        restored = restored
          .split(`\u0000${index.toString()}\u0000`)
          .join(phrase);
      });
      return restored.trim();
    })
    .filter((segment) => segment.length > 0);
}

/** Parses a leading numeric quantity, including fractions and mixed numbers. */
function takeQuantity(tokens: string[]): number | null {
  const fraction = (token: string): number | null => {
    const match = /^(\d+)\/(\d+)$/.exec(token);
    if (!match) return null;
    const denominator = Number(match[2]);
    return denominator === 0 ? null : Number(match[1]) / denominator;
  };

  if (tokens.length === 0) return null;
  const first = tokens[0];

  const asFraction = fraction(first);
  if (asFraction !== null) {
    tokens.shift();
    return asFraction;
  }

  if (/^\d+(\.\d+)?$/.test(first)) {
    tokens.shift();
    // Mixed number: "1 1/2 cups".
    if (tokens.length > 0) {
      const nextFraction = fraction(tokens[0]);
      if (nextFraction !== null) {
        tokens.shift();
        return Number(first) + nextFraction;
      }
    }
    return Number(first);
  }

  // "200g" written without a space.
  const glued = /^(\d+(?:\.\d+)?)([a-z]+)$/.exec(first);
  if (glued && glued[2] in MASS_UNITS) {
    tokens[0] = glued[2];
    return Number(glued[1]);
  }

  if (first in NUMBER_WORDS) {
    tokens.shift();
    return NUMBER_WORDS[first];
  }

  return null;
}

function parseSegment(segment: string, options: ParseOptions): DetectedItem[] {
  const tokens = segment.split(" ").filter((token) => token.length > 0);
  if (tokens.length === 0) return [];

  const quantity = takeQuantity(tokens);

  // An explicit mass unit ends the guessing: use it directly.
  let massGrams: number | null = null;
  if (tokens.length > 0 && tokens[0] in MASS_UNITS) {
    massGrams = MASS_UNITS[tokens[0]];
    tokens.shift();
  }

  let measure: string | null = null;
  if (massGrams === null && tokens.length > 0 && tokens[0] in MEASURE_ALIASES) {
    measure = MEASURE_ALIASES[tokens[0]];
    tokens.shift();
  }

  let sizeMultiplier = 1;
  const remaining: string[] = [];
  for (const token of tokens) {
    if (token in SIZE_MULTIPLIER) {
      sizeMultiplier = SIZE_MULTIPLIER[token];
      continue;
    }
    if (FILLER_WORDS.has(token)) continue;
    remaining.push(token);
  }

  const name = remaining.join(" ").replace(/[^a-z0-9 %-]/g, "").trim();
  if (name.length === 0) return [];

  const count = quantity ?? 1;

  const combo = COMBOS[name];
  if (combo) {
    const parts = combo.flatMap((part) => parseSegment(part, options));
    const usual = parts.reduce((sum, part) => sum + part.grams, 0);
    // A weight or measure is the whole plate, shared out like the usual one;
    // otherwise each part is one usual serving per plate named.
    const total =
      massGrams !== null
        ? count * massGrams
        : measure
          ? count * (options.containers?.[measure] ?? measureToGrams(measure, name) ?? usual) * sizeMultiplier
          : count * sizeMultiplier * usual;
    const factor = total / usual;
    const guessed = massGrams === null && measure === null && quantity === null;
    return parts.map((part) => ({
      name: part.name,
      grams: Math.min(MAX_GRAMS, Math.max(MIN_GRAMS, Math.round(part.grams * factor))),
      ...(part.pieces !== undefined ? { pieces: Math.round(part.pieces * factor * 10) / 10 } : {}),
      ...(guessed ? { estimated: true } : {}),
    }));
  }

  // A standard vessel ("1 katori dal", not the user's own katori): its grams
  // at the standard size, so a later edit can teach the vessel's size.
  let portion: ItemPortion | undefined;
  const grams = (() => {
    if (massGrams !== null) return count * massGrams;
    if (measure) {
      const ml = options.containers?.[measure];
      if (ml) return count * ml * densityOf(name) * sizeMultiplier;
      const standard = count * (measureToGrams(measure, name) ?? DEFAULT_PORTION_GRAMS) * sizeMultiplier;
      if (!isLearnedUnit(measure)) return standard;
      portion = { unit: measure, amount: count * sizeMultiplier, standardGrams: Math.round(standard) };
      return standard * (options.unitScale?.[measure] ?? 1);
    }
    const perItem = itemToGrams(name);
    if (perItem !== null) return count * perItem * sizeMultiplier;
    return count * DEFAULT_PORTION_GRAMS * sizeMultiplier;
  })();

  const clamped = Math.min(MAX_GRAMS, Math.max(MIN_GRAMS, Math.round(grams)));
  const byPiece = massGrams === null && measure === null;
  const estimated = byPiece && quantity === null ? { estimated: true } : {};
  if (byPiece) return [{ name, grams: clamped, pieces: count * sizeMultiplier, ...estimated }];
  return [{ name, grams: clamped, ...(portion && clamped === Math.round(grams) ? { portion } : {}) }];
}

function titleCase(text: string): string {
  return text
    .split(" ")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function buildMealName(items: DetectedItem[]): string {
  if (items.length === 0) return "Meal";
  const named = items.slice(0, 3).map((item) => titleCase(item.name));
  if (named.length === 1) return named[0];
  return `${named.slice(0, -1).join(", ")} with ${named[named.length - 1]}`;
}

/**
 * Parses a meal description into named items with gram weights.
 *
 * @param description Free text, e.g. "two slices of toast with avocado".
 * @returns Items and a generated meal name. `items` is empty when nothing
 *   food-like could be extracted.
 */
export default function parseDescription(description: string, options: ParseOptions = {}): DetectedMeal {
  const segments = splitSegments(normalize(description));

  // The same food named twice adds up; pieces only while every mention is in pieces.
  const merged = new Map<string, DetectedItem>();
  for (const parsed of segments.flatMap((segment) => parseSegment(segment, options))) {
    const prev = merged.get(parsed.name);
    if (!prev) {
      merged.set(parsed.name, parsed);
      continue;
    }
    const pieces = prev.pieces !== undefined && parsed.pieces !== undefined ? prev.pieces + parsed.pieces : undefined;
    merged.set(parsed.name, { name: parsed.name, grams: prev.grams + parsed.grams, ...(pieces !== undefined ? { pieces } : {}) });
  }

  const items: DetectedItem[] = [...merged.values()].map((item) => ({ ...item, grams: Math.min(MAX_GRAMS, item.grams) }));

  return { mealName: buildMealName(items), items };
}

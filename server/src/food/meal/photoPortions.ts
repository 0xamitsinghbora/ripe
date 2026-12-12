import { isLearnedUnit, type ItemPortion, type LearnedUnit } from "../../../../shared/domain";
import { densityOf } from "./portionPriors";

/**
 * Turning what the photo model can judge well into grams, here rather than
 * in the model: household units (ISS-055) and the plate or katori as a ruler
 * (ISS-054).
 */

/** Units the photo model may answer in for foods it can't count. */
export const HOUSEHOLD_UNITS = ["katori", "bowl", "ladle", "cup", "glass", "tbsp", "tsp"] as const;
export type HouseholdUnit = (typeof HOUSEHOLD_UNITS)[number];

/** Millilitres per unit: Indian household measures (NIN), steel-katori sized. */
const UNIT_ML: Record<HouseholdUnit, number> = {
  katori: 150,
  bowl: 250,
  // A serving ladle (karchi) of dal or rice.
  ladle: 75,
  // A tea cup, not a US measuring cup.
  cup: 150,
  glass: 250,
  tbsp: 15,
  tsp: 5,
};

/**
 * Household grams and the model's own gram guess must be within this factor of
 * each other (either way) for the household grams to be used (ISS-059).
 * Revisit with the weighed-plate eval (ISS-052).
 */
export const UNIT_AGREEMENT = 2;

/** Whether household-unit grams roughly agree with a gram guess; with no guess they stand. */
export function unitAgrees(household: number, guess: number | undefined): boolean {
  if (guess === undefined || !(guess > 0)) return true;
  return household / guess <= UNIT_AGREEMENT && guess / household <= UNIT_AGREEMENT;
}

/**
 * `amount` `unit`s of a food in grams: the user's own container of that kind
 * first (their katori may hold 200 ml), then the household measure scaled to
 * the size learned from their edits (ISS-058), times the food's density.
 * `portion` is set when a standard vessel was used, so a later edit can teach
 * its size. Undefined for a nonsense amount.
 */
export function householdPortion(
  unit: HouseholdUnit,
  amount: number,
  food: string,
  containers: Partial<Record<string, number>> = {},
  unitScale: Partial<Record<LearnedUnit, number>> = {}
): { grams: number; portion?: ItemPortion } | undefined {
  if (!(amount > 0 && amount <= 10)) return undefined;
  const density = densityOf(food);
  const own = containers[unit];
  if (own !== undefined) return { grams: Math.round(amount * own * density) };
  const standardGrams = Math.round(amount * UNIT_ML[unit] * density);
  if (!isLearnedUnit(unit)) return { grams: standardGrams };
  const grams = Math.round(standardGrams * (unitScale[unit] ?? 1));
  return { grams, portion: { unit, amount, standardGrams } };
}

/** Grams of `amount` `unit`s of a food (see `householdPortion`). */
export function householdGrams(
  unit: HouseholdUnit,
  amount: number,
  food: string,
  containers: Partial<Record<string, number>> = {},
  unitScale: Partial<Record<LearnedUnit, number>> = {}
): number | undefined {
  return householdPortion(unit, amount, food, containers, unitScale)?.grams;
}

/** A box on the photo: [ymin, xmin, ymax, xmax], each 0-1000 (Gemini's `box_2d`). */
export type Box = [number, number, number, number];

/** Things of known size the photo model can point at. */
export const REFERENCE_KINDS = ["thali", "plate", "quarter plate", "katori", "bowl", "banana leaf"] as const;
export type ReferenceKind = (typeof REFERENCE_KINDS)[number];

/** Rim diameter in cm of the usual Indian steel ware (and a cut banana leaf's length). */
const REFERENCE_CM: Record<ReferenceKind, number> = {
  thali: 30,
  plate: 26,
  "quarter plate": 18,
  katori: 9,
  bowl: 13,
  "banana leaf": 40,
};

/**
 * How high a dry food heaps on a plate, cm, keyed by a substring of its name.
 * Only foods that sit in a mound: curries and dal take the shape of their
 * katori (household units handle those), breads are counted in pieces.
 */
const HEAP_CM: Record<string, number> = {
  rice: 3,
  chawal: 3,
  biryani: 3.5,
  pulao: 3,
  khichdi: 2.5,
  upma: 2.5,
  poha: 3,
  pongal: 2.5,
  sabzi: 2,
  sabji: 2,
  bhaji: 2,
  aloo: 2.5,
  bhurji: 2,
  salad: 3,
  sprouts: 2.5,
  chaat: 3,
  noodles: 3,
  pasta: 3,
};

/** A heap is rounder than a block: about this share of its box's volume. */
const HEAP_FILL = 0.55;

export function isBox(value: unknown): value is Box {
  return (
    Array.isArray(value) &&
    value.length === 4 &&
    value.every((n) => typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 1000) &&
    value[2] > value[0] &&
    value[3] > value[1]
  );
}

function longestKey(table: Record<string, number>, food: string): number | undefined {
  const name = food.toLowerCase();
  let best: string | undefined;
  for (const key of Object.keys(table)) if (name.includes(key) && (!best || key.length > best.length)) best = key;
  return best === undefined ? undefined : table[best];
}

/**
 * Grams of a heaped food from its box, measured against a plate or katori of
 * known size in the same photo. The reference's long side is its true
 * diameter; its short side shows how much the camera angle squashes depth,
 * which is undone for the food too. Undefined for foods that don't heap or
 * when the boxes don't make sense.
 */
export function scaleGrams(food: { name: string; box: Box }, reference: { kind: ReferenceKind; box: Box }): number | undefined {
  const heap = longestKey(HEAP_CM, food.name);
  if (heap === undefined) return undefined;
  const [ry0, rx0, ry1, rx1] = reference.box;
  const refLong = Math.max(ry1 - ry0, rx1 - rx0);
  const refShort = Math.min(ry1 - ry0, rx1 - rx0);
  if (refLong < 50) return undefined;
  const cmPerUnit = REFERENCE_CM[reference.kind] / refLong;
  // Seen from the side a round plate is an ellipse: short/long is the squash.
  const squash = Math.max(0.3, refShort / refLong);
  const [fy0, fx0, fy1, fx1] = food.box;
  const areaCm2 = ((fy1 - fy0) * (fx1 - fx0) * cmPerUnit ** 2 * Math.PI) / 4 / squash;
  // A food box bigger than its plate is a misread.
  if (areaCm2 > (Math.PI / 4) * REFERENCE_CM[reference.kind] ** 2 * 1.1) return undefined;
  return Math.round(areaCm2 * heap * HEAP_FILL * densityOf(food.name));
}

/**
 * The model's gram guess and the measured one together: their geometric
 * mean, so neither a wild guess nor a skewed box wins alone.
 */
export function blendGrams(guess: number | undefined, measured: number | undefined): number | undefined {
  if (measured === undefined || !(measured > 0)) return guess;
  if (guess === undefined || !(guess > 0)) return measured;
  return Math.round(Math.sqrt(guess * measured));
}

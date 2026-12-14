/**
 * Weight/volume units found on consumer kitchen scales.
 *
 * `ml` and `floz` are volume units. Scales that offer them assume a density of
 * 1 g/ml (they are a water/milk convenience mode), so we convert on that same
 * assumption. That is correct for water, roughly right for milk and juice, and
 * wrong for oil or honey — callers should prefer a weight unit when accuracy
 * matters.
 */
import { KG_PER_LB, ML_PER_FL_OZ } from "../units/conversions";

export type ScaleUnit = "g" | "kg" | "oz" | "lb" | "ml" | "floz";

/** Grams per one unit. Volume units assume 1 g/ml. */
const GRAMS_PER_UNIT: Record<ScaleUnit, number> = {
  g: 1,
  kg: 1000,
  oz: 28.349523125,
  lb: KG_PER_LB * 1000,
  ml: 1,
  floz: ML_PER_FL_OZ,
};

/** Human-readable label for a unit. */
export const UNIT_LABEL: Record<ScaleUnit, string> = {
  g: "g",
  kg: "kg",
  oz: "oz",
  lb: "lb",
  ml: "ml",
  floz: "fl oz",
};

/** Converts a reading in `unit` to grams. */
export function toGrams(value: number, unit: ScaleUnit): number {
  return value * GRAMS_PER_UNIT[unit];
}

/**
 * Plausible maximum reading per unit, used to reject OCR misreads such as a
 * dropped decimal point ("1.5" recognized as "15"). Consumer kitchen scales
 * top out around 5 kg / 11 lb.
 */
export const MAX_PLAUSIBLE: Record<ScaleUnit, number> = {
  g: 5000,
  kg: 5,
  oz: 176,
  lb: 11,
  ml: 5000,
  floz: 169,
};

/**
 * Decimal places a scale realistically shows for a unit. Used to reject
 * readings with impossible precision.
 */
export const MAX_DECIMALS: Record<ScaleUnit, number> = {
  g: 1,
  kg: 3,
  oz: 2,
  lb: 3,
  ml: 1,
  floz: 2,
};

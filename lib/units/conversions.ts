/** Physical unit conversion constants and helpers. */
import { KG_PER_LB, kgToLbs, lbsToKg, round1 } from "@/shared/math";
import type { WeightUnit } from "@/shared/domain";

export { KG_PER_LB, kgToLbs, lbsToKg };
const M_PER_IN = 0.0254;
const CM_PER_IN = 2.54;
export const ML_PER_FL_OZ = 29.5735296;

/** A weight in kg shown in `unit`, to one decimal. */
export function weightInUnit(kg: number, unit: WeightUnit): number {
  return round1(unit === "lbs" ? kgToLbs(kg) : kg);
}

/** A weight entered in `unit`, in kg. */
export function weightToKg(value: number, unit: WeightUnit): number {
  return unit === "lbs" ? lbsToKg(value) : value;
}

export function roundWeightInUnit(kg: number, unit: WeightUnit): number {
  return Math.round(unit === "lbs" ? kgToLbs(kg) : kg);
}

export function inToM(inches: number): number {
  return inches * M_PER_IN;
}

export function mToIn(meters: number): number {
  return meters / M_PER_IN;
}

export function cmToIn(cm: number): number {
  return cm / CM_PER_IN;
}

export function inToCm(inches: number): number {
  return inches * CM_PER_IN;
}

export function inToFtIn(inches: number): { feet: number; inches: number } {
  const feet = Math.floor(inches / 12);
  const remainingInches = Math.round(inches % 12);
  return { feet, inches: remainingInches };
}

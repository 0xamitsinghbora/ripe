import { lbsToKg, weightInUnit, weightToKg } from "@/lib/units/conversions";
import type { WeightUnit } from "@/shared/domain";
import { findLibraryExercise } from "@/shared/planning/exerciseLibrary";

/** One plate step on a bar, or one dumbbell up, in each unit. */
export const UNIT_STEP_KG: Record<WeightUnit, number> = { kg: 2.5, lbs: lbsToKg(5) };

export function formatLoad(kg: number, unit: WeightUnit): string {
  return `${weightInUnit(kg, unit)} ${unit}`;
}

/** Subtle hint clarifying per-hand loading for bilateral dumbbell/kettlebell moves. */
export function weightHint(exercise: { equipment: string; exerciseName?: string }): string | undefined {
  const eq = exercise.equipment.toLowerCase();
  const name = (exercise.exerciseName ?? "").toLowerCase();
  if (/\b(?:goblet|pullover)\b/.test(name)) return undefined;
  if (eq.includes("dumbbell")) return "Per dumbbell";
  if (eq.includes("kettlebell")) return "Per kettlebell";
  return undefined;
}

const UNILATERAL_NAME_RE = /\b(?:single[- ]arm|one[- ]arm|single[- ]leg|one[- ]leg|unilateral|concentration)\b/i;

/**
 * Multiplier for total volume tonnage: 2 for bilateral per-hand dumbbell or
 * kettlebell lifts (e.g. Dumbbell Bench Press), 1 for unilateral, goblet,
 * pullover, barbell, cable, machine, and bodyweight lifts.
 */
export function loadMultiplier(exercise: { equipment: string; exerciseName?: string }): 1 | 2 {
  if (!weightHint(exercise)) return 1;
  if (UNILATERAL_NAME_RE.test(exercise.exerciseName ?? "")) return 1;
  return 2;
}

/** Sets counted in seconds (a plank), not reps. */
export function isTimed(exercise: { exerciseName: string; exerciseId?: string; targetReps?: string }): boolean {
  if (exercise.targetReps && /\bsec/i.test(exercise.targetReps)) return true;
  const known = findLibraryExercise(exercise.exerciseId ?? "") ?? findLibraryExercise(exercise.exerciseName);
  return known?.repStyle === "seconds";
}

/** Moves done with the body alone have no weight to enter. */
export function isBodyweight(exercise: { equipment: string }): boolean {
  return exercise.equipment.toLowerCase() === "bodyweight";
}

/** The reps a plan starts with: the low end of "8-12", 30 from "30 sec". */
export function firstTarget(targetReps: string | undefined, fallback = 10): number {
  const found = /\d+/.exec(targetReps ?? "");
  return found ? Number(found[0]) : fallback;
}

/** "3 × 8–12 · 12 kg", "3 × 30 sec". */
export function setsLine(sets: number, reps: string, weightKg: number | undefined, unit: WeightUnit): string {
  const range = reps.replace(/(\d)\s*-\s*(\d)/g, "$1–$2");
  const base = `${sets} × ${range}`;
  return weightKg && weightKg > 0 ? `${base} · ${formatLoad(weightKg, unit)}` : base;
}

/**
 * How much − and + change the weight: 1 kg for dumbbells under 10 kg,
 * else 2.5 kg. In pounds, 5 lb.
 */
export function weightStepKg(equipment: string, currentKg: number, direction: 1 | -1, unit: WeightUnit): number {
  if (unit === "lbs") return UNIT_STEP_KG.lbs;
  const light = currentKg < 10 || (currentKg === 10 && direction === -1);
  return light && equipment.toLowerCase() === "dumbbell" ? 1 : UNIT_STEP_KG.kg;
}

/** The weight after one tap of − or +, never below zero. */
export function steppedWeight(equipment: string, currentKg: number, direction: 1 | -1, unit: WeightUnit): number {
  const next = currentKg + direction * weightStepKg(equipment, currentKg, direction, unit);
  // Whole steps in the user's unit, so 5 lb stays 5 lb after many taps.
  return Math.max(0, weightToKg(weightInUnit(next, unit), unit));
}

/** Reps to ask for after a swap: a plank's 30 seconds make no sense for crunches. */
export function repsAfterSwap(targetReps: string, to: { exerciseName: string; exerciseId: string }): string {
  const timed = isTimed(to);
  if (timed === /\bsec/i.test(targetReps)) return targetReps;
  return timed ? "30 sec" : "10";
}

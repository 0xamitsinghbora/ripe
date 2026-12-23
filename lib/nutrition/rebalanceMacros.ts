import type { Targets } from "@/shared/domain";
import { clamp } from "@/shared/math";
import { SPLIT_LIMITS } from "./macroSplit";

export type Macro = "protein" | "carbs" | "fat";

/** kcal in one gram. */
const KCAL: Record<Macro, number> = { protein: 4, carbs: 4, fat: 9 };

/** Grams that make up `percent` of the calories. */
const gramsFor = (calories: number, macro: Macro, percent: number) => (calories * percent) / 100 / KCAL[macro];

/** The grams a macro can be set to at these calories, whole grams. */
export function macroRange(targets: Targets, macro: Macro): { min: number; max: number } {
  const { calories } = targets;
  // The macro that gives way keeps its own minimum.
  if (macro === "carbs") {
    const left = calories - targets.protein * KCAL.protein;
    return {
      min: Math.ceil(Math.max(gramsFor(calories, "carbs", SPLIT_LIMITS.carbsMin), (left - calories * (SPLIT_LIMITS.fat.max / 100)) / KCAL.carbs)),
      max: Math.floor((left - calories * (SPLIT_LIMITS.fat.min / 100)) / KCAL.carbs),
    };
  }
  const other = macro === "protein" ? targets.fat * KCAL.fat : targets.protein * KCAL.protein;
  const room = (calories * (1 - SPLIT_LIMITS.carbsMin / 100) - other) / KCAL[macro];
  return {
    min: Math.ceil(gramsFor(calories, macro, SPLIT_LIMITS[macro].min)),
    max: Math.floor(Math.min(room, gramsFor(calories, macro, SPLIT_LIMITS[macro].max))),
  };
}

/**
 * The targets with one macro changed and the calories kept: carbs take up
 * what protein or fat gives or needs, and fat does it for carbs.
 */
export function rebalanceMacros(targets: Targets, changed: { macro: Macro; grams: number }): Targets {
  const { macro } = changed;
  const { min, max } = macroRange(targets, macro);
  const next = { ...targets, [macro]: Math.round(clamp(changed.grams, min, Math.max(min, max))) };
  if (macro === "carbs") {
    return { ...next, fat: Math.round((next.calories - next.protein * KCAL.protein - next.carbs * KCAL.carbs) / KCAL.fat) };
  }
  return { ...next, carbs: Math.round((next.calories - next.protein * KCAL.protein - next.fat * KCAL.fat) / KCAL.carbs) };
}

/**
 * The targets at other calories: protein and fat stay and carbs take the
 * change, until carbs run out; then fat gives way, and protein last.
 */
export function withCalories(targets: Targets, calories: number): Targets {
  const minCarbs = gramsFor(calories, "carbs", SPLIT_LIMITS.carbsMin);
  const protein = Math.min(targets.protein, Math.round(gramsFor(calories, "protein", SPLIT_LIMITS.protein.max)));
  const fatRoom = (calories - protein * KCAL.protein - minCarbs * KCAL.carbs) / KCAL.fat;
  const fat = Math.round(
    Math.max(gramsFor(calories, "fat", SPLIT_LIMITS.fat.min), Math.min(targets.fat, fatRoom)),
  );
  return { calories, protein, fat, carbs: Math.max(0, Math.round((calories - protein * KCAL.protein - fat * KCAL.fat) / KCAL.carbs)) };
}

export type CycleMacroDeltas = {
  kcalDelta: number;
  proteinDeltaG: number;
  carbsDeltaG: number;
  fatDeltaG: number;
};

/**
 * Applies day-level calorie adjustments (festival banking, craving trims, pause)
 * via `withCalories`, then layers cycle-phase macro deltas directly so e.g.
 * luteal `+100 kcal · +15 g carbs · +4 g fat` matches what Cycle displays.
 */
export function withDayAdjustments(
  targets: Targets,
  dayCalories: number,
  cycleAdjustment?: CycleMacroDeltas,
): Targets {
  const roundedDay = Math.round(dayCalories);
  const baseKcal = Math.round(targets.calories);
  if (roundedDay <= 0) return targets;
  const nonCycleKcal = roundedDay - (cycleAdjustment?.kcalDelta ?? 0);
  const base =
    nonCycleKcal > 0 && nonCycleKcal !== baseKcal
      ? withCalories({ ...targets, calories: baseKcal || nonCycleKcal }, nonCycleKcal)
      : targets;
  if (!cycleAdjustment) return base;
  return {
    calories: roundedDay,
    protein: Math.max(0, Math.round(base.protein + cycleAdjustment.proteinDeltaG)),
    carbs: Math.max(0, Math.round(base.carbs + cycleAdjustment.carbsDeltaG)),
    fat: Math.max(0, Math.round(base.fat + cycleAdjustment.fatDeltaG)),
  };
}

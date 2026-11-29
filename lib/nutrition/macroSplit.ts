import type { Profile, Targets } from "@/lib/db/types";

export type MacroSplit = NonNullable<Profile["macroSplit"]>;

/** Bounds a split can be set to, in percent of calories. */
export const SPLIT_LIMITS = {
  protein: { min: 10, max: 50 },
  fat: { min: 15, max: 50 },
  /** Carbs get the rest, never less than this. */
  carbsMin: 5,
} as const;

/** Percent of calories each macro gives in `targets`. */
export function splitOf(targets: Targets): MacroSplit & { carbs: number } {
  const kcal = Math.max(1, targets.calories);
  const protein = Math.round(((targets.protein * 4) / kcal) * 100);
  const fat = Math.round(((targets.fat * 9) / kcal) * 100);
  return { protein, fat, carbs: Math.max(0, 100 - protein - fat) };
}

export function clampSplit(split: MacroSplit): MacroSplit {
  const protein = Math.min(SPLIT_LIMITS.protein.max, Math.max(SPLIT_LIMITS.protein.min, Math.round(split.protein)));
  const fatMax = Math.min(SPLIT_LIMITS.fat.max, 100 - SPLIT_LIMITS.carbsMin - protein);
  const fat = Math.min(fatMax, Math.max(SPLIT_LIMITS.fat.min, Math.round(split.fat)));
  return { protein, fat };
}

/**
 * The same calories, divided the user's way. Calories stay the plan's: they
 * follow weight and goal, while the split is a matter of taste.
 */
export function applyMacroSplit(targets: Targets, split: MacroSplit | undefined): Targets {
  if (!split) return targets;
  const { protein, fat } = clampSplit(split);
  const carbs = 100 - protein - fat;
  return {
    calories: targets.calories,
    protein: Math.round((targets.calories * protein) / 400),
    fat: Math.round((targets.calories * fat) / 900),
    carbs: Math.round((targets.calories * carbs) / 400),
  };
}

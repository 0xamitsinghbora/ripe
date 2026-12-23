import { findLibraryExercise, type Muscle } from "@/shared/planning/exerciseLibrary";

export type MuscleHighlightData = {
  primary: Muscle[];
  secondary: Muscle[];
  /** True when at least one highlighted muscle is visible from the front view. */
  showFront: boolean;
  /** True when at least one highlighted muscle is visible from the back view. */
  showBack: boolean;
};

const FRONT_MUSCLES: ReadonlySet<Muscle> = new Set([
  "chest",
  "shoulders",
  "quads",
  "biceps",
  "core",
]);

const BACK_MUSCLES: ReadonlySet<Muscle> = new Set([
  "back",
  "shoulders",
  "hamstrings",
  "glutes",
  "triceps",
  "calves",
]);

/**
 * Resolves the primary and secondary muscles to highlight on the compact
 * front/back silhouette. Returns undefined for unknown or conditioning-only
 * exercises that don't target a specific muscle group.
 */
export function getMuscleHighlight(idOrName: string): MuscleHighlightData | undefined {
  const ex = findLibraryExercise(idOrName);
  if (!ex) return undefined;
  const primary = ex.primary;
  const secondary = ex.secondary.filter((m) => !primary.includes(m));
  const all = [...primary, ...secondary];
  if (all.length === 0) return undefined;
  return {
    primary,
    secondary,
    showFront: all.some((m) => FRONT_MUSCLES.has(m)),
    showBack: all.some((m) => BACK_MUSCLES.has(m)),
  };
}

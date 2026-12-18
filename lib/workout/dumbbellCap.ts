import { EXERCISE_LIBRARY } from "@/shared/planning/exerciseLibrary";
import type { DoubleProgressionRecommendation } from "@/shared/api";

/** Reps a capped exercise may climb to before the advice switches to slower lowering. */
const MAX_CAPPED_REPS = 20;

/** True for exercises done with dumbbells and nothing heavier (no barbell, machine or cable). */
export function usesOnlyDumbbells(exerciseName: string): boolean {
  const lower = exerciseName.toLowerCase();
  const ex = EXERCISE_LIBRARY.find((e) => e.name.toLowerCase() === lower);
  if (!ex?.equipment.includes("dumbbell")) return false;
  return !ex.equipment.some((e) => e === "barbell" || e === "machine" || e === "cable");
}

/**
 * Keeps weight targets within the heaviest dumbbell the user owns. A target
 * above it stays at that weight and asks for more reps instead (then a
 * slower lowering, once reps are high). Keys are "<exercise name>::<reps>".
 */
export function capToDumbbells(
  targets: Readonly<Record<string, DoubleProgressionRecommendation>>,
  maxKg: number | undefined,
): Record<string, DoubleProgressionRecommendation> {
  if (!maxKg || maxKg <= 0) return { ...targets };
  const out: Record<string, DoubleProgressionRecommendation> = {};
  for (const [key, rec] of Object.entries(targets)) {
    const name = key.split("::")[0] ?? key;
    if (rec.nextTargetWeightKg <= maxKg || !usesOnlyDumbbells(name)) {
      out[key] = rec;
      continue;
    }
    const previous = rec.nextTargetWeightKg - rec.deltaKg;
    const reps = Math.min(rec.nextTargetReps + 2, MAX_CAPPED_REPS);
    out[key] = {
      ...rec,
      nextTargetWeightKg: maxKg,
      deltaKg: Math.round((maxKg - previous) * 10) / 10,
      nextTargetReps: reps,
      reason:
        reps >= MAX_CAPPED_REPS
          ? `${maxKg} kg is your heaviest dumbbell. Lower each rep over 3 seconds to keep it hard.`
          : `${maxKg} kg is your heaviest dumbbell, so aim for ${reps} reps instead.`,
    };
  }
  return out;
}

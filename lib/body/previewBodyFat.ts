/**
 * Keeps goal preview illustrations realistic relative to the projected BMI so
 * a modest cut does not display a shredded physique when the target BMI is
 * still in a higher band. Does not alter macro or weight-target calculations.
 */
export function realisticPreviewBodyFat(
  sex: "male" | "female",
  targetBodyFat: number,
  targetBmi?: number,
): number {
  if (targetBmi === undefined || !Number.isFinite(targetBmi)) return targetBodyFat;
  if (sex === "male") {
    // BMI >= 27 maps visually closer to "average" (20-25%) than "fit" (15-20%) or "lean".
    if (targetBmi >= 27) return Math.max(targetBodyFat, 20.5);
    if (targetBmi >= 25) return Math.max(targetBodyFat, 16);
  }
  if (sex === "female") {
    // Keep modest-cut female previews out of the ultra-defined "lean" six-pack band.
    if (targetBmi >= 27) return Math.max(targetBodyFat, 29);
    if (targetBmi >= 23.5) return Math.max(targetBodyFat, 23.5);
  }
  return targetBodyFat;
}

/** Keeps the preview muscle illustration proportional to the projected BMI and timeframe. */
export function realisticPreviewMuscle<M extends "never" | "beginner" | "intermediate" | "advanced">(
  sex: "male" | "female",
  muscle: M,
  targetBmi?: number,
): M | "beginner" {
  if (sex === "female" && muscle === "intermediate" && targetBmi !== undefined && targetBmi >= 23.5) {
    return "beginner";
  }
  return muscle;
}

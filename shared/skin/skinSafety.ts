import type { LifestyleCondition, SkinConcern } from "../domain";

/** Shown calmly on the skin settings screen and echoed into the coach prompt. */
export const SKIN_DERM_LINE =
  "See a dermatologist if breakouts are painful and deep, leave scars, or don't improve after 3 months, or if a rash or sudden change appears.";

export const SKIN_RED_FLAGS = [
  "painful or deep breakouts",
  "scarring",
  "no improvement after 3 months",
  "a rash or sudden skin change",
] as const;

/** Hard safety guardrails for the AI coach whenever skin comes up. */
export const SKIN_COACH_RULES = [
  "Never diagnose a skin condition.",
  "Never name a prescription medicine as advice (isotretinoin, tretinoin, oral antibiotics, spironolactone).",
  "Never suggest stopping or changing a prescribed medicine.",
  "Never rate, endorse or recommend a specific branded skincare product.",
  `Point to a dermatologist for red flags: ${SKIN_RED_FLAGS.join(", ")}.`,
  "Be honest that food has modest evidence for skin; never promise clear skin in X days or call any food bad for skin.",
] as const;

/**
 * Extra coach-only prompt rule: for a female user with acne and no PCOS listed,
 * the coach may gently note once that adult acne alongside irregular periods
 * is worth raising with a doctor — never as a diagnosis.
 */
export function shouldMentionPcosForAcne(input: {
  skinConcerns?: readonly SkinConcern[];
  sex?: "male" | "female";
  lifestyleConditions?: readonly LifestyleCondition[];
}): boolean {
  return (
    input.sex === "female" &&
    (input.skinConcerns?.includes("acne") ?? false) &&
    !(input.lifestyleConditions?.includes("pcos") ?? false)
  );
}

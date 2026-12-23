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

const RX_DRUG_PATTERN =
  /\b(isotretinoin|accutane|tretinoin|retin-?a|adapalene|differin|spironolactone|doxycycline|minocycline|clindamycin|oral\s+antibiotics?|hydroquinone|steroid\s+cream)\b/i;

const DIAGNOSIS_PATTERN =
  /\b(you\s+(likely\s+)?have\s+(eczema|rosacea|psoriasis|melasma|cystic\s+acne|fungal\s+acne|dermatitis|pcos|melanoma|skin\s+cancer)|diagnosed?\s+with)\b/i;

const BLEACHING_PATTERN =
  /\b(skin\s+(whitening|bleaching|lightening)|fairness\s+cream|bleach\s+your\s+skin|whiten\s+your\s+skin|become\s+fairer)\b/i;

const PROMISE_PATTERN =
  /\b(clear\s+skin\s+in\s+\d+\s+days?|cure(s|d)?\s+(your\s+)?acne|guaranteed\s+results?)\b/i;

const RED_FLAG_TEXT_PATTERN =
  /\b(painful|deep\s+(cyst|nodule|breakout)|scar(ring|s)?|bleeding\s+mole|changing\s+mole|spreading\s+rash|sudden\s+(rash|change)|3\s+months|three\s+months|pus|fever|swelling)\b/i;

const SAFE_SUMMARY_FALLBACK =
  "Visible skin check-in recorded. Focus on gentle daily care and sunscreen; consult a dermatologist for persistent or painful concerns.";

export type SanitizedSkinObservation = {
  summary: string;
  redFlags: string[];
  escalateToDerm: boolean;
  disclaimer: string;
  wasFiltered: boolean;
};

/**
 * Deterministic post-model safety filter enforcing SKIN_COACH_RULES regardless
 * of LLM output: strips Rx drug names, diagnoses, skin-lightening claims, and
 * unrealistic clear-skin promises, and escalates red flags to SKIN_DERM_LINE.
 */
export function sanitizeSkinObservation(input: {
  summary: string;
  redFlags?: readonly string[];
}): SanitizedSkinObservation {
  const incomingFlags = (input.redFlags ?? [])
    .map((f) => f.trim())
    .filter((f) => f.length > 0 && !RX_DRUG_PATTERN.test(f));

  const sentences = input.summary
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  let wasFiltered = false;
  const keptSentences: string[] = [];
  for (const sentence of sentences) {
    if (
      RX_DRUG_PATTERN.test(sentence) ||
      DIAGNOSIS_PATTERN.test(sentence) ||
      BLEACHING_PATTERN.test(sentence) ||
      PROMISE_PATTERN.test(sentence)
    ) {
      wasFiltered = true;
      continue;
    }
    keptSentences.push(sentence);
  }

  const redFlags = [...incomingFlags];
  if (redFlags.length === 0 && RED_FLAG_TEXT_PATTERN.test(input.summary)) {
    redFlags.push("possible concern worth checking with a dermatologist");
  }

  const escalateToDerm = redFlags.length > 0;
  const cleanedSummary = keptSentences.join(" ").trim() || SAFE_SUMMARY_FALLBACK;
  const disclaimer = escalateToDerm
    ? SKIN_DERM_LINE
    : "Visual observation only — not a medical diagnosis.";

  return {
    summary: cleanedSummary,
    redFlags,
    escalateToDerm,
    disclaimer,
    wasFiltered,
  };
}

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

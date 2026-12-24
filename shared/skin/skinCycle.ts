import type { SkinConcern } from "../domain";

export type SkinCyclePhaseInput = {
  /** 1-indexed day within the current cycle. */
  day: number;
  /** Usual cycle length in days. */
  length: number;
  /** Days until next expected period; negative when later than usual. */
  daysLeft: number;
};

export type SkinCycleNote = {
  phaseLabel: string;
  note: string;
};

/**
 * Calm, non-causal observational note linking cycle timing to skin care habits.
 * Never diagnoses hormonal conditions or claims food/cycle causation.
 */
export function skinCycleNote(
  phase: SkinCyclePhaseInput | undefined,
  concerns: readonly SkinConcern[] | undefined,
): SkinCycleNote | null {
  if (!phase || phase.day < 1) return null;
  const list = concerns ?? [];
  const hasAcneOrOily = list.includes("acne") || list.includes("oily");
  const hasDryOrSensitive = list.includes("dry") || list.includes("sensitive");

  // Days 1–5: menstrual window.
  if (phase.day <= 5) {
    return {
      phaseLabel: "Period days",
      note: hasDryOrSensitive
        ? "Some people notice skin feels drier or more reactive during their period. Keeping cleansing gentle and moisturising well can feel more comfortable."
        : "Some people notice skin feels slightly more sensitive early in the cycle. Keep new active introductions paused if anything stings.",
    };
  }

  // Late luteal window (~6 days before expected period).
  if (phase.daysLeft >= 0 && phase.daysLeft <= 6) {
    return {
      phaseLabel: "Pre-period window",
      note: hasAcneOrOily
        ? "Skin can look a bit shinier or get occasional breakouts in the week before a period. Stick to your steady routine and avoid picking or adding harsh scrubs."
        : "Some people notice extra shine or congestion in the week before a period. A gentle cleanse and consistent SPF usually work best.",
    };
  }

  // Mid-cycle / follicular window.
  if (phase.day <= Math.round(phase.length * 0.55)) {
    return {
      phaseLabel: "Early-to-mid cycle",
      note: "Many people find skin feels calmer during this stretch — a good time to stay consistent or patch test a single new product if you plan to add one.",
    };
  }

  // Early luteal window.
  return {
    phaseLabel: "Mid-to-late cycle",
    note: "Keeping your AM/PM routine simple and consistent helps spot whether any skin changes match a new product rather than timing alone.",
  };
}

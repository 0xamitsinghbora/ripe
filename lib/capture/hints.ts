export type HintSet = "day" | "late" | "training";

/**
 * What the empty capture bar suggests, one after another, so it reads as a
 * place to log anything and to ask the coach. Each works typed as it is, and
 * is short enough for the bar on a small phone.
 */
export const CAPTURE_HINTS: Record<HintSet, readonly string[]> = {
  day: [
    "Log 2 rotis and dal",
    "Ask what to eat next",
    "Log 500 ml water",
    "Ask why I feel tired",
    "Log weight 72 kg",
    "Ask how to lose fat",
  ],
  late: ["Log a glass of milk", "Ask how to sleep well", "Log 500 ml water", "Ask for a light snack"],
  training: ["Log bench 3 × 8", "Ask how to squat", "Log push ups 3 × 12", "Ask about sore legs"],
};

/** The hint to show after `turn` changes, personalizing weight and injury-safe examples. */
export function hintAt(
  set: HintSet,
  turn: number,
  weightLabel?: string,
  injuries?: readonly string[],
  skipWeightHint = false,
): string {
  const hints = skipWeightHint
    ? CAPTURE_HINTS[set].filter((h) => h !== "Log weight 72 kg")
    : CAPTURE_HINTS[set];
  const hint = hints[turn % hints.length];
  if (weightLabel && hint === "Log weight 72 kg") {
    return `Log weight ${weightLabel}`;
  }
  if (
    hint === "Ask how to squat" &&
    injuries?.some((i) => i === "knee_pain" || i === "lower_back_injury")
  ) {
    return "Ask how to warm up";
  }
  return hint;
}

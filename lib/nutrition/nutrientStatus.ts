/** `enough`: more is better, up to the target. `limit`: stay under it. */
export type NutrientKind = "enough" | "limit";

/** What the amount covers: a day still going, a finished (or planned) day, or a week's average. */
export type NutrientPeriod = "today" | "day" | "week";

export type NutrientStatus = { label: string; needsAttention: boolean };

/**
 * How an amount sits against its target, in words. While the day is still
 * going, being short of a target isn't a problem yet; going over a limit is.
 */
export function nutrientStatus(
  value: number,
  target: number,
  kind: NutrientKind,
  period: NutrientPeriod = "week",
): NutrientStatus {
  const ratio = target > 0 ? value / target : kind === "enough" ? 1 : 0;
  if (kind === "limit") {
    if (ratio > 1) return { label: "Over the limit", needsAttention: true };
    if (ratio > 0.85) return { label: "Close to limit", needsAttention: false };
    return { label: "Fine", needsAttention: false };
  }
  if (ratio >= 0.9) return { label: "Fine", needsAttention: false };
  if (period === "today") return { label: "Still to come", needsAttention: false };
  if (ratio >= 0.6) return { label: "A little low", needsAttention: false };
  return { label: period === "week" ? "Low this week" : "Low", needsAttention: true };
}

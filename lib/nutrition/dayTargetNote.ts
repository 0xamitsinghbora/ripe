import type { DayAdjustmentReason } from "@/shared/nutrition/dayTargets";
import { formatNumber } from "@/shared/math";

type DayTarget = {
  change: number;
  reasons: readonly DayAdjustmentReason[];
  /** The part of `change` that weekend banking made. */
  banked?: number;
  paused: boolean;
};

/** Why this day's target differs from the plan's, in a few words. Undefined when it doesn't. */
export function dayTargetNote({ change, reasons, banked = 0, paused }: DayTarget): string | undefined {
  if (paused) return "Paused: maintenance";
  const amount = formatNumber(Math.abs(Math.round(change)));
  if (Math.round(change) === 0) return undefined;
  if (banked !== 0 && reasons.length === 0) {
    return change > 0 ? `${amount} extra you saved on weekdays` : `Saving ${amount} for Saturday`;
  }
  if (change > 0) return reasons.includes("festival_day") ? `Festival: ${amount} extra` : `${amount} extra today`;
  if (reasons.includes("festival_bank") && reasons.includes("craving_trim")) return `Trimmed ${amount} for a treat and a festival`;
  if (reasons.includes("festival_bank")) return `Saving ${amount} for the festival`;
  if (reasons.includes("craving_trim")) return `Trimmed ${amount} for a treat`;
  return `Trimmed ${amount} today`;
}

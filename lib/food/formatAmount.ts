import { amountParts, type AmountParts } from "@/shared/food/foodUnits";

/** Formats amount parts: "250 ml", "1.2 kg", "2 pcs", "1 slice". */
export function formatAmountParts({ value, unit }: AmountParts): string {
  if (unit === "piece") return value === 1 ? `${value} pc` : `${value} pcs`;
  if (unit === "slice") return value === 1 ? `${value} slice` : `${value} slices`;
  return `${value} ${unit}`;
}

/** Grams of a named food in the unit people use for it. */
export function formatAmount(name: string | undefined, grams: number): string {
  return formatAmountParts(amountParts(name, grams));
}

import { t as staticT, type TranslateFn } from "@/lib/i18n";
import { amountParts, type AmountParts } from "./foodUnits";

/** Formats amount parts: "250 ml", "1.2 kg", "2 pcs", "1 slice". */
export function formatAmountParts({ value, unit }: AmountParts, t: TranslateFn = staticT): string {
  if (unit === "piece") return t("foodUnits.piece", { count: value });
  if (unit === "slice") return t("foodUnits.slice", { count: value });
  return `${value} ${unit}`;
}

/** Grams of a named food in the unit people use for it. */
export function formatAmount(name: string | undefined, grams: number, t: TranslateFn = staticT): string {
  return formatAmountParts(amountParts(name, grams), t);
}

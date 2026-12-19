import type { MenuScanPick } from "@/shared/api";
import type { Macros } from "@/shared/domain";

const round10 = (kcal: number) => Math.round(kcal / 10) * 10;

/** "6 pieces · 360 to 420 kcal". Restaurant food is always a range. */
export function menuPickAmount({ portion, kcalMin, kcalMax }: MenuScanPick): string {
  const kcal = kcalMin === kcalMax ? `about ${kcalMin} kcal` : `${kcalMin} to ${kcalMax} kcal`;
  return [portion.trim(), kcal].filter(Boolean).join(" · ");
}

/**
 * What logging a pick counts: the middle of its range, the protein the menu
 * reading gave, and the rest as carbs and fat in equal calories, since a menu
 * doesn't say.
 */
export function menuPickMacros({ kcalMin, kcalMax, proteinG = 0 }: MenuScanPick): Macros {
  const calories = round10((kcalMin + kcalMax) / 2);
  const protein = Math.min(proteinG, calories / 4);
  const rest = calories - protein * 4;
  return { calories, protein: Math.round(protein), carbs: Math.round(rest / 2 / 4), fat: Math.round(rest / 2 / 9) };
}

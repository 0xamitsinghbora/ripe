import { PRICED_STAPLES, type PricedStaple, type StaplePrices } from "@/shared/domain";
import type { MealsPerDay } from "@/shared/plans/idealMealsPerDay";
import { DAYS_PER_MONTH } from "@/shared/math";

/** How a day is eaten: a number of meals, or a fast's two. */
export type MealPattern = "3" | "4" | "5" | "fasting";

export function mealPatternOf(mealsPerDay: MealsPerDay, ramzanMode: boolean): MealPattern {
  return ramzanMode || mealsPerDay === 2 ? "fasting" : (String(mealsPerDay) as MealPattern);
}

export function settingsOfPattern(pattern: MealPattern): { mealsPerDay: MealsPerDay; ramzanMode: boolean } {
  return pattern === "fasting"
    ? { mealsPerDay: 2, ramzanMode: true }
    : { mealsPerDay: Number(pattern) as MealsPerDay, ramzanMode: false };
}

/** "Skip breakfast" only means something with three meals a day. */
export function canSkipBreakfast(pattern: MealPattern): boolean {
  return pattern === "3";
}

export const BREAKFAST_HOURS = [7, 8, 9] as const;

/** Which breakfast choice a saved reminder time is nearest to. */
export function nearestBreakfastHour(minutes: number): (typeof BREAKFAST_HOURS)[number] {
  return BREAKFAST_HOURS.reduce((best, hour) =>
    Math.abs(hour * 60 - minutes) < Math.abs(best * 60 - minutes) ? hour : best,
  );
}

export type TypedPrices = Partial<Record<PricedStaple, string>>;

export function typedPrices(saved: StaplePrices | undefined): TypedPrices {
  return Object.fromEntries(PRICED_STAPLES.flatMap((key) => (saved?.[key] === undefined ? [] : [[key, String(saved[key])]])));
}

/** The prices typed, as numbers. Blank and broken ones are left to the typical price. */
export function parsePrices(typed: TypedPrices): StaplePrices | undefined {
  const prices = Object.fromEntries(
    PRICED_STAPLES.flatMap((key) => {
      const value = Number(typed[key]?.trim());
      return Number.isFinite(value) && value > 0 ? [[key, value]] : [];
    }),
  );
  return Object.keys(prices).length > 0 ? prices : undefined;
}

/** The picked allergies and the typed ones, once each, without "none". */
export function mergeAllergies(picked: readonly string[], typed: string): string[] {
  const extra = typed.split(",").map((part) => part.trim().toLowerCase());
  return [...new Set([...picked.filter((name) => name !== "none"), ...extra])].filter(Boolean);
}

/** Ticks an allergy on or off. */
export function toggleAllergy(picked: readonly string[], name: string): string[] {
  const others = picked.filter((item) => item !== "none" && item !== name);
  return picked.includes(name) ? others : [...others, name];
}

/** Four monthly budgets from what was set up to what the protein target needs. */
export function budgetLadder(dailyBudget: number, dailyNeeded: number): number[] {
  const steps = [0, 0.33, 0.67, 1].map((t) => Math.round(dailyBudget + (dailyNeeded - dailyBudget) * t) * DAYS_PER_MONTH);
  return [...new Set(steps)];
}

/** Changes protein and gives the calories back to carbs, so the day's total stays. */
export function withProtein(
  macros: { protein: number; carbs: number; fat: number },
  protein: number | undefined,
): { protein: number; carbs: number; fat: number } {
  if (protein === undefined) return macros;
  return { protein, fat: macros.fat, carbs: Math.max(0, Math.round(macros.carbs + macros.protein - protein)) };
}

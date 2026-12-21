import type { MeasurementSystem } from "@/shared/domain";
import { round1 } from "@/shared/math";
import { kcalPerKg } from "@/shared/nutrition/computeCalorieTarget";
import { kgToLbs } from "@/lib/units/conversions";

const toShown = (kg: number, system: MeasurementSystem | undefined) =>
  system === "imperial" ? kgToLbs(kg) : kg;

/** Whole-unit difference between rounded goal and start weights, so `round(start) + delta === round(goal)`. */
export function shownWholeDelta(
  startKg: number,
  goalKg: number,
  system: MeasurementSystem | undefined,
): number {
  return Math.round(toShown(goalKg, system)) - Math.round(toShown(startKg, system));
}

/**
 * Muscle and fat deltas in whole display units whose sum always equals
 * `round(targetWeight) - round(startWeight)`.
 */
export function goalBreakdown(params: {
  startKg: number;
  targetWeightKg: number;
  muscleKg: number;
  fatKg: number;
  system: MeasurementSystem | undefined;
}): { net: number; muscle: number; fat: number } {
  const { startKg, targetWeightKg, muscleKg, system } = params;
  const net = shownWholeDelta(startKg, targetWeightKg, system);
  const muscle = muscleKg >= 0.5 ? Math.round(toShown(muscleKg, system)) : 0;
  return { net, muscle, fat: net - muscle };
}

/**
 * Weekly rate (kg/week) to display beside a daily calorie gap. Uses the
 * planned rate normally so Plan Reveal matches Profile; switches to the gap's
 * implied rate when a calorie floor or deficit cap significantly slows it.
 */
export function displayedWeeklyRateKg(plannedWeeklyRateKg: number, dailyGapKcal: number): number {
  const planned = Math.abs(plannedWeeklyRateKg);
  const implied = (Math.abs(dailyGapKcal) * 7) / kcalPerKg;
  return Math.abs(implied - planned) > 0.05 ? implied : planned;
}

/**
 * Difference between two weights at 1-decimal display precision, matching
 * `formatWeight(w, system, true)` on both endpoints.
 */
export function shownDecimalGap(
  fromKg: number,
  toKg: number,
  system: MeasurementSystem | undefined,
): number {
  return round1(Math.abs(round1(toShown(toKg, system)) - round1(toShown(fromKg, system))));
}

/** Formats a positive display-unit amount (at 1 decimal max, dropping `.0`). */
export function formatShownAmount(amount: number, system: MeasurementSystem | undefined): string {
  const unit = system === "imperial" ? "lbs" : "kg";
  return `${round1(amount)} ${unit}`;
}

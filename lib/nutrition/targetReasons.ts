import { formatWeight } from "@/lib/units/localization";
import type { MeasurementSystem, ProfileData } from "@/shared/domain";
import { kgToLbs } from "@/shared/math";
import { weeklyChangeKg, type CalorieRange } from "./calorieRange";

const kcal = (n: number) => Math.round(n).toLocaleString("en-IN");

/** Slower than this holds the weight, kg a week. */
const HOLDS_KG = 0.05;

/** "1.4 g per kg of your weight". */
export function proteinReason(grams: number, data: Pick<ProfileData, "weight" | "measurementSystem">): string {
  const isImperial = data.measurementSystem === "imperial";
  const weight = isImperial ? kgToLbs(data.weight) : data.weight;
  return `${(grams / weight).toFixed(1)} g per ${isImperial ? "lb" : "kg"} of your weight`;
}

/** What these calories do, next to what the body uses and the floor. */
export function targetsNote(calories: number, range: CalorieRange, system?: MeasurementSystem): string {
  const weekly = weeklyChangeKg(calories, range.maintenance);
  const does =
    Math.abs(weekly) < HOLDS_KG
      ? "keeps your weight steady"
      : `${weekly < 0 ? "loses" : "gains"} about ${formatWeight(Math.abs(weekly), system, true)} a week`;
  return `Your body uses about ${kcal(range.maintenance)} kcal a day. ${kcal(calories)} ${does}. We won't go below ${kcal(range.min)} for you.`;
}

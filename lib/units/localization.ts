import type { BudgetTier } from "@/shared/plans/regionalDatabases";
import { round1 } from "@/shared/math";
import { cmToIn, inToFtIn, kgToLbs, mToIn } from "./conversions";
import type { ScaleUnit } from "../scale/units";
import { detectUserCountry } from "./countries";
import type { MeasurementSystem, WeightUnit } from "@/shared/domain";

type UserLocaleInfo = {
  countryCode: string;
  countryName: string;
  flag: string;
  currencyCode: string;
  currencySymbol: string;
  regionCode: string;
  isIndianRegion: boolean;
  measurementSystem: MeasurementSystem;
  weightUnit: WeightUnit;
  heightUnit: "cm" | "ft_in";
  scaleUnit: ScaleUnit;
  defaultHeight: number;
  defaultWeight: number;
};

type LocalizedBudgetOption = {
  id: BudgetTier;
  label: string;
  amountFormatted: string;
  dailyRateFormatted: string;
  monthlyAmount: number;
  description: string;
};

export function getUserLocaleInfo(): UserLocaleInfo {
  const country = detectUserCountry();

  return {
    countryCode: country.code,
    countryName: country.name,
    flag: country.flag,
    currencyCode: country.currencyCode,
    currencySymbol: country.currencySymbol,
    regionCode: country.code,
    isIndianRegion: true,
    measurementSystem: country.measurementSystem,
    weightUnit: country.weightUnit,
    heightUnit: country.heightUnit,
    scaleUnit: country.scaleUnit,
    defaultHeight: country.defaultHeight,
    defaultWeight: country.defaultWeight,
  };
}

export function formatHeight(
  meters: number,
  system: MeasurementSystem = getUserLocaleInfo().measurementSystem
): string {
  if (system === "imperial") {
    const { feet, inches } = inToFtIn(mToIn(meters));
    return `${feet}'${inches}"`;
  }
  return `${Math.round(meters * 100)} cm`;
}

export function formatWeight(
  kg: number,
  system: MeasurementSystem = getUserLocaleInfo().measurementSystem,
  decimals = false
): string {
  if (system === "imperial") {
    const lbs = kgToLbs(kg);
    return decimals ? `${round1(lbs)} lbs` : `${Math.round(lbs)} lbs`;
  }
  return decimals ? `${round1(kg)} kg` : `${Math.round(kg)} kg`;
}

export function formatMeasurement(
  cm: number,
  system: MeasurementSystem = getUserLocaleInfo().measurementSystem
): string {
  if (system === "imperial") {
    return `${Math.round(cmToIn(cm))} in`;
  }
  return `${Math.round(cm)} cm`;
}

export function formatCurrency(amount: number): string {
  const { currencySymbol } = getUserLocaleInfo();
  return `${currencySymbol}${Math.round(amount).toLocaleString("en-IN")}`;
}

export function getLocalizedBudgetOptions(): LocalizedBudgetOption[] {
  const country = detectUserCountry();

  const { budget, moderate, premium } = country.budgetTiers;

  return [
    {
      id: "budget",
      label: "Budget-friendly",
      amountFormatted: budget.formatted,
      dailyRateFormatted: budget.daily,
      monthlyAmount: budget.monthly,
      description: budget.desc,
    },
    {
      id: "moderate",
      label: "Balanced / moderate",
      amountFormatted: moderate.formatted,
      dailyRateFormatted: moderate.daily,
      monthlyAmount: moderate.monthly,
      description: moderate.desc,
    },
    {
      id: "premium",
      label: "Flexible / premium",
      amountFormatted: premium.formatted,
      dailyRateFormatted: premium.daily,
      monthlyAmount: premium.monthly,
      description: premium.desc,
    },
  ];
}

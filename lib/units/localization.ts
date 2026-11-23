import inToFtIn from "./inToFtIn";
import mToIn from "./mToIn";
import kgToLbs from "./kgToLbs";
import type { ScaleUnit } from "../scale/units";
import {
  detectUserCountry,
  getCountryByCode,
  type CountryInfo,
} from "./countries";
import { t } from "@/lib/i18n/engine";

export type UserLocaleInfo = {
  countryCode: string;
  countryName: string;
  flag: string;
  currencyCode: string;
  currencySymbol: string;
  regionCode: string;
  isIndianRegion: boolean;
  isUSRegion: boolean;
  measurementSystem: "metric" | "imperial";
  weightUnit: "kg" | "lbs";
  heightUnit: "cm" | "ft_in";
  scaleUnit: ScaleUnit;
  defaultHeight: number;
  defaultWeight: number;
};

export type LocalizedBudgetOption = {
  id: "budget" | "moderate" | "premium";
  label: string;
  amountFormatted: string;
  dailyRateFormatted: string;
  monthlyAmount: number;
  description: string;
};

export function getUserLocaleInfo(countryCode?: string): UserLocaleInfo {
  let country: CountryInfo;

  if (countryCode) {
    country = getCountryByCode(countryCode);
  } else {
    country = detectUserCountry();
  }

  const isIndianRegion = country.code === "IN";
  const isUSRegion = country.code === "US";

  return {
    countryCode: country.code,
    countryName: country.name,
    flag: country.flag,
    currencyCode: country.currencyCode,
    currencySymbol: country.currencySymbol,
    regionCode: country.code,
    isIndianRegion,
    isUSRegion,
    measurementSystem: country.measurementSystem,
    weightUnit: country.weightUnit,
    heightUnit: country.heightUnit,
    scaleUnit: country.scaleUnit,
    defaultHeight: country.defaultHeight,
    defaultWeight: country.defaultWeight,
  };
}

export function getDefaultMeasurementSystem(
  countryCode?: string
): "metric" | "imperial" {
  return getUserLocaleInfo(countryCode).measurementSystem;
}

export function getDefaultScaleUnit(countryCode?: string): ScaleUnit {
  return getUserLocaleInfo(countryCode).scaleUnit;
}

export function formatHeight(
  meters: number,
  system: "metric" | "imperial" = getUserLocaleInfo().measurementSystem
): string {
  if (system === "imperial") {
    const { feet, inches } = inToFtIn(mToIn(meters));
    return `${feet}'${inches}"`;
  }
  return `${Math.round(meters * 100)} cm`;
}

export function formatWeight(
  kg: number,
  system: "metric" | "imperial" = getUserLocaleInfo().measurementSystem,
  decimals = false
): string {
  if (system === "imperial") {
    const lbs = kgToLbs(kg);
    return decimals
      ? `${Math.round(lbs * 10) / 10} lbs`
      : `${Math.round(lbs)} lbs`;
  }
  return decimals
    ? `${Math.round(kg * 10) / 10} kg`
    : `${Math.round(kg)} kg`;
}

export function formatMeasurement(
  cm: number,
  system: "metric" | "imperial" = getUserLocaleInfo().measurementSystem
): string {
  if (system === "imperial") {
    return `${Math.round(cm / 2.54)} in`;
  }
  return `${Math.round(cm)} cm`;
}

export function formatCurrency(
  amount: number,
  countryCode?: string
): string {
  const { currencySymbol, isIndianRegion } = getUserLocaleInfo(countryCode);

  if (isIndianRegion) {
    return `${currencySymbol}${Math.round(amount).toLocaleString("en-IN")}`;
  }

  if (amount < 10) {
    return `${currencySymbol}${amount.toFixed(2)}`;
  }
  return `${currencySymbol}${Math.round(amount).toLocaleString()}`;
}

/** Country data stores "~$5 / day"; swap the English unit for the active language. */
function perDay(daily: string): string {
  return daily.replace("/ day", t("budgetTier.perDay"));
}

export function getLocalizedBudgetOptions(
  countryCode?: string
): LocalizedBudgetOption[] {
  const country = countryCode
    ? getCountryByCode(countryCode)
    : detectUserCountry();

  const { budget, moderate, premium } = country.budgetTiers;

  return [
    {
      id: "budget",
      label: t("budgetTier.budget"),
      amountFormatted: budget.formatted,
      dailyRateFormatted: perDay(budget.daily),
      monthlyAmount: budget.monthly,
      description: budget.desc,
    },
    {
      id: "moderate",
      label: t("budgetTier.moderate"),
      amountFormatted: moderate.formatted,
      dailyRateFormatted: perDay(moderate.daily),
      monthlyAmount: moderate.monthly,
      description: moderate.desc,
    },
    {
      id: "premium",
      label: t("budgetTier.premium"),
      amountFormatted: premium.formatted,
      dailyRateFormatted: perDay(premium.daily),
      monthlyAmount: premium.monthly,
      description: premium.desc,
    },
  ];
}

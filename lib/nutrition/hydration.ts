/**
 * Hydration & Fluid Tracking Localization Engine
 *
 * Provides localized fluid volume units (ml / L vs fl oz / gal),
 * hydration recommendations, quick-log presets, and MMKV-backed persistence.
 */

import { storage } from "@/lib/storage/mmkv";
import { format } from "date-fns";
import { getClimateHydrationMultiplier } from "../units/healthStandards";

export type MeasurementSystem = "metric" | "imperial";
export type FluidUnit = "ml" | "l" | "fl_oz" | "gal";

export const ML_PER_FL_OZ = 29.5735296;
export const ML_PER_LITER = 1000;
export const FL_OZ_PER_GALLON = 128;
export const ML_PER_GALLON = 3785.411784;

/**
 * Fluid Volume Conversions
 */
export function mlToFlOz(ml: number): number {
  return ml / ML_PER_FL_OZ;
}

export function flOzToMl(flOz: number): number {
  return flOz * ML_PER_FL_OZ;
}

export function lToGallon(liters: number): number {
  return liters / 3.785411784;
}

export function gallonToL(gallons: number): number {
  return gallons * 3.785411784;
}

/**
 * Hydration Quick Presets
 */
export type HydrationPreset = {
  id: string;
  amountMl: number;
  label: string;
  shortLabel: string;
};

export const METRIC_HYDRATION_PRESETS: HydrationPreset[] = [
  { id: "glass_250", amountMl: 250, label: "Glass (250 ml)", shortLabel: "+250 ml" },
  { id: "can_330", amountMl: 330, label: "Can (330 ml)", shortLabel: "+330 ml" },
  { id: "bottle_500", amountMl: 500, label: "Bottle (500 ml)", shortLabel: "+500 ml" },
  { id: "bottle_750", amountMl: 750, label: "Large (750 ml)", shortLabel: "+750 ml" },
  { id: "shaker_1000", amountMl: 1000, label: "Shaker (1 L)", shortLabel: "+1.0 L" },
];

export const IMPERIAL_HYDRATION_PRESETS: HydrationPreset[] = [
  { id: "cup_8", amountMl: Math.round(8 * ML_PER_FL_OZ), label: "Cup (8 fl oz)", shortLabel: "+8 oz" },
  { id: "bottle_16_9", amountMl: 500, label: "Bottle (16.9 fl oz)", shortLabel: "+16.9 oz" },
  { id: "tumbler_24", amountMl: Math.round(24 * ML_PER_FL_OZ), label: "Tumbler (24 fl oz)", shortLabel: "+24 oz" },
  { id: "quart_32", amountMl: Math.round(32 * ML_PER_FL_OZ), label: "Quart (32 fl oz)", shortLabel: "+32 oz" },
];

export function getHydrationPresets(system: MeasurementSystem): HydrationPreset[] {
  return system === "imperial" ? IMPERIAL_HYDRATION_PRESETS : METRIC_HYDRATION_PRESETS;
}

/**
 * Calculate recommended daily water intake based on body weight, sex, activity,
 * and geographic climate zone (tropical/arid vs temperate).
 * Standard clinical guideline: ~35 ml / kg of body weight + 350-500 ml per 30m of exercise,
 * with climate multiplier (+15% in tropical/arid regions).
 */
export function calculateRecommendedHydration(
  weightKg?: number,
  sex?: "male" | "female" | "other",
  activityMinutes = 0,
  countryCode?: string
): number {
  let base: number;
  if (!weightKg || weightKg <= 0) {
    base = sex === "female" ? 2000 : 2500;
  } else {
    // Base: 35 ml per kg
    base = weightKg * 35;
  }

  // Add 350ml per 30 minutes of activity
  if (activityMinutes > 0) {
    base += (activityMinutes / 30) * 350;
  }

  // Apply climate-zone multiplier (e.g. +15% in tropical/arid climates)
  const climate = getClimateHydrationMultiplier(countryCode);
  const recommended = base * climate.multiplier;

  // Round to nearest 50 ml
  return Math.round(recommended / 50) * 50;
}

/**
 * Format fluid intake according to regional unit.
 */
export function formatFluid(
  amountMl: number,
  system: MeasurementSystem,
  options?: {
    decimals?: number;
    showUnit?: boolean;
    useLitersThreshold?: number; // threshold in ml to show as Liters
  }
): string {
  const showUnit = options?.showUnit ?? true;
  const decimals = options?.decimals ?? 1;

  if (system === "imperial") {
    const flOz = mlToFlOz(amountMl);
    const formatted = flOz >= 10 ? Math.round(flOz).toString() : flOz.toFixed(decimals);
    return showUnit ? `${formatted} fl oz` : formatted;
  }

  const threshold = options?.useLitersThreshold ?? 1000;
  if (amountMl >= threshold) {
    const liters = amountMl / 1000;
    const formatted = liters % 1 === 0 ? liters.toFixed(0) : liters.toFixed(decimals);
    return showUnit ? `${formatted} L` : formatted;
  }

  const formatted = Math.round(amountMl).toString();
  return showUnit ? `${formatted} ml` : formatted;
}

/**
 * Format fluid volume returning separate value and unit strings.
 */
export function formatFluidParts(
  amountMl: number,
  system: MeasurementSystem
): { value: string; unit: string } {
  if (system === "imperial") {
    const flOz = mlToFlOz(amountMl);
    return {
      value: flOz >= 10 ? Math.round(flOz).toString() : flOz.toFixed(1),
      unit: "fl oz",
    };
  }

  if (amountMl >= 1000) {
    const liters = amountMl / 1000;
    return {
      value: liters % 1 === 0 ? liters.toFixed(0) : liters.toFixed(1),
      unit: "L",
    };
  }

  return {
    value: Math.round(amountMl).toString(),
    unit: "ml",
  };
}

/**
 * Hydration Log Data Structure
 */
export type HydrationEntry = {
  id: string;
  amountMl: number;
  timestamp: string;
};

export type DailyHydrationLog = {
  date: string;
  totalMl: number;
  targetMl: number;
  entries: HydrationEntry[];
};

const HYDRATION_KEY_PREFIX = "hydration_log_";
const HYDRATION_TARGET_KEY = "hydration_custom_target_ml";

function getTodayKey(date?: Date | string): string {
  if (!date) return format(new Date(), "yyyy-MM-dd");
  if (typeof date === "string") return date;
  return format(date, "yyyy-MM-dd");
}

/**
 * Get custom hydration target or calculate default.
 */
export function getHydrationTarget(
  weightKg?: number,
  sex?: "male" | "female" | "other",
  countryCode?: string
): number {
  const stored = storage.getNumber(HYDRATION_TARGET_KEY);
  if (stored && stored > 0) return stored;
  return calculateRecommendedHydration(weightKg, sex, 0, countryCode);
}

/**
 * Set custom hydration target.
 */
export function setHydrationTarget(targetMl: number): void {
  storage.set(HYDRATION_TARGET_KEY, targetMl);
}

/**
 * Get daily hydration log from MMKV.
 */
export function getDailyHydration(date?: Date | string): DailyHydrationLog {
  const dateKey = getTodayKey(date);
  const raw = storage.getString(`${HYDRATION_KEY_PREFIX}${dateKey}`);

  if (raw) {
    try {
      const parsed = JSON.parse(raw) as DailyHydrationLog;
      return parsed;
    } catch {
      // Fallback
    }
  }

  return {
    date: dateKey,
    totalMl: 0,
    targetMl: getHydrationTarget(),
    entries: [],
  };
}

/**
 * Log fluid intake.
 */
export function logHydration(
  amountMl: number,
  date?: Date | string
): DailyHydrationLog {
  const dateKey = getTodayKey(date);
  const current = getDailyHydration(dateKey);

  const entry: HydrationEntry = {
    id: `hyd_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
    amountMl,
    timestamp: new Date().toISOString(),
  };

  const updated: DailyHydrationLog = {
    ...current,
    totalMl: Math.max(0, current.totalMl + amountMl),
    entries: [entry, ...current.entries],
  };

  storage.set(`${HYDRATION_KEY_PREFIX}${dateKey}`, JSON.stringify(updated));
  return updated;
}

/**
 * Remove a specific hydration entry (e.g. undo).
 */
export function removeHydrationLog(
  entryId: string,
  date?: Date | string
): DailyHydrationLog {
  const dateKey = getTodayKey(date);
  const current = getDailyHydration(dateKey);

  const targetEntry = current.entries.find((e) => e.id === entryId);
  const deduction = targetEntry ? targetEntry.amountMl : 0;

  const updated: DailyHydrationLog = {
    ...current,
    totalMl: Math.max(0, current.totalMl - deduction),
    entries: current.entries.filter((e) => e.id !== entryId),
  };

  storage.set(`${HYDRATION_KEY_PREFIX}${dateKey}`, JSON.stringify(updated));
  return updated;
}

/**
 * Reset daily hydration log.
 */
export function resetDailyHydration(date?: Date | string): DailyHydrationLog {
  const dateKey = getTodayKey(date);
  const resetLog: DailyHydrationLog = {
    date: dateKey,
    totalMl: 0,
    targetMl: getHydrationTarget(),
    entries: [],
  };

  storage.set(`${HYDRATION_KEY_PREFIX}${dateKey}`, JSON.stringify(resetLog));
  return resetLog;
}

/**
 * Hydration & Fluid Tracking Localization Engine
 *
 * Provides localized fluid volume units (ml / L vs fl oz / gal),
 * hydration recommendations, quick-log presets, and MMKV-backed persistence.
 */

import { useMMKVNumber } from "react-native-mmkv";
import { readJson, storage, writeJson } from "@/lib/storage/mmkv";
import generateId from "@/lib/db/id";
import { dayKey } from "@/lib/mealPlan/planDay";
import { ML_PER_FL_OZ } from "@/lib/units/conversions";
import { computeHydrationTarget, type HydrationTargetOptions } from "./hydrationTarget";

import type { MeasurementSystem } from "@/shared/domain";

function mlToFlOz(ml: number): number {
  return ml / ML_PER_FL_OZ;
}

export function flOzToMl(flOz: number): number {
  return flOz * ML_PER_FL_OZ;
}

/**
 * Hydration Quick Presets
 */
type HydrationPreset = {
  id: string;
  amountMl: number;
  label: string;
  shortLabel: string;
};

const METRIC_HYDRATION_PRESETS: HydrationPreset[] = [
  { id: "glass_250", amountMl: 250, label: "Glass (250 ml)", shortLabel: "+250 ml" },
  { id: "can_330", amountMl: 330, label: "Can (330 ml)", shortLabel: "+330 ml" },
  { id: "bottle_500", amountMl: 500, label: "Bottle (500 ml)", shortLabel: "+500 ml" },
  { id: "bottle_750", amountMl: 750, label: "Large (750 ml)", shortLabel: "+750 ml" },
  { id: "shaker_1000", amountMl: 1000, label: "Shaker (1 L)", shortLabel: "+1.0 L" },
];

const IMPERIAL_HYDRATION_PRESETS: HydrationPreset[] = [
  { id: "cup_8", amountMl: Math.round(8 * ML_PER_FL_OZ), label: "Cup (8 fl oz)", shortLabel: "+8 oz" },
  { id: "bottle_16_9", amountMl: 500, label: "Bottle (16.9 fl oz)", shortLabel: "+16.9 oz" },
  { id: "tumbler_24", amountMl: Math.round(24 * ML_PER_FL_OZ), label: "Tumbler (24 fl oz)", shortLabel: "+24 oz" },
  { id: "quart_32", amountMl: Math.round(32 * ML_PER_FL_OZ), label: "Quart (32 fl oz)", shortLabel: "+32 oz" },
];

export function getHydrationPresets(system: MeasurementSystem): HydrationPreset[] {
  return system === "imperial" ? IMPERIAL_HYDRATION_PRESETS : METRIC_HYDRATION_PRESETS;
}

/**
 * Calculate recommended daily water intake based on body weight and sex,
 * with +15% tropical/subtropical climate baseline for India.
 */
export function getHydrationTarget(
  weightKg?: number,
  sex?: "male" | "female",
  options?: HydrationTargetOptions,
): number {
  return computeHydrationTarget(weightKg, sex, options);
}

/**
 * Format fluid intake according to regional unit.
 */
export function formatFluid(amountMl: number, system: MeasurementSystem): string {
  const { value, unit } = formatFluidParts(amountMl, system);
  return `${value} ${unit}`;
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
type HydrationEntry = {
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
type HydrationMonthBucket = Record<string, DailyHydrationLog>;

function monthKeyOf(dateKey: string): string {
  return dateKey.slice(0, 7);
}

/** The monthly MMKV bucket key holding a day's log (24 keys/yr max instead of 365). */
export function hydrationLogKey(date?: Date | string): string {
  return `${HYDRATION_KEY_PREFIX}${monthKeyOf(getTodayKey(date))}`;
}
function getTodayKey(date?: Date | string): string {
  if (!date) return dayKey(new Date());
  if (typeof date === "string") return date;
  return dayKey(date);
}

/**
 * Get daily hydration log from the monthly MMKV bucket.
 */
export function getDailyHydration(date?: Date | string): DailyHydrationLog {
  const dateKey = getTodayKey(date);
  const bucket = readJson<HydrationMonthBucket>(hydrationLogKey(dateKey), {});
  return bucket[dateKey] ?? {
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
    id: generateId(),
    amountMl,
    timestamp: new Date().toISOString(),
  };

  const updated: DailyHydrationLog = {
    ...current,
    totalMl: Math.max(0, current.totalMl + amountMl),
    entries: [entry, ...current.entries],
  };

  const monthStorageKey = hydrationLogKey(dateKey);
  const bucket = readJson<HydrationMonthBucket>(monthStorageKey, {});
  writeJson(monthStorageKey, { ...bucket, [dateKey]: updated });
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

  const monthStorageKey = hydrationLogKey(dateKey);
  const bucket = readJson<HydrationMonthBucket>(monthStorageKey, {});
  writeJson(monthStorageKey, { ...bucket, [dateKey]: updated });
  return updated;
}

/** Storage key of the one-tap water size, for screens that subscribe to it. */
export const QUICK_WATER_KEY = "hydration_quick_ml";

/**
 * The amount the one-tap water button adds: the last size picked on its
 * long-press sheet, else the smallest glass of the user's units.
 */
export function getQuickWaterMl(system: MeasurementSystem): number {
  const stored = storage.getNumber(QUICK_WATER_KEY);
  if (stored && stored > 0) return stored;
  return getHydrationPresets(system)[0].amountMl;
}

/** Reactive usual glass size (falls back to smallest preset for the unit system). */
export function useQuickWaterMl(system: MeasurementSystem): number {
  const [stored] = useMMKVNumber(QUICK_WATER_KEY, storage);
  return stored && stored > 0 ? stored : getQuickWaterMl(system);
}

export function setQuickWaterMl(amountMl: number): void {
  storage.set(QUICK_WATER_KEY, Math.round(amountMl));
}

export function resetHydration(): void {
  storage.delete(QUICK_WATER_KEY);
  for (const key of storage.getAllKeys()) {
    if (key.startsWith(HYDRATION_KEY_PREFIX)) storage.delete(key);
  }
}

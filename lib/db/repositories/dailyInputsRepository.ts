import { createJsonStore, readJson, writeJson } from "@/lib/storage/mmkv";
import type { DailyInputEntry, DailyInputMonth } from "@/shared/domain";
import {
  clampSleepHours,
  clampSteps,
  dayKeyFromDate,
  mergeDailyInput,
  monthKeyOfDay,
  monthKeysBetween,
  type DailyInputPatch,
} from "./dailyInputsMerge";

export { clampSleepHours, clampSteps, dayKeyFromDate, mergeDailyInput, monthKeyOfDay, monthKeysBetween };
export type { DailyInputPatch };

/**
 * Monthly MMKV buckets for daily Fitness OS activity & recovery inputs
 * (`daily_inputs_YYYY-MM`), matching `hydration_log_YYYY-MM` and `plan_log_YYYY-MM`.
 */

export const DAILY_INPUTS_PREFIX = "daily_inputs_";

export function bucketKey(monthKey: string): string {
  return `${DAILY_INPUTS_PREFIX}${monthKey}`;
}

export function getDailyInputMonth(monthKey: string): DailyInputMonth {
  return readJson<DailyInputMonth>(bucketKey(monthKey), {});
}

export function saveDailyInputMonth(monthKey: string, data: DailyInputMonth): void {
  writeJson(bucketKey(monthKey), data);
}

export function getDailyInput(day: string): DailyInputEntry | undefined {
  return getDailyInputMonth(monthKeyOfDay(day))[day];
}

/** Saves a user correction (always `"manual"`, winning over future Health Connect syncs). */
export function upsertManualDailyInput(day: string, patch: DailyInputPatch, now = Date.now()): DailyInputEntry {
  const mk = monthKeyOfDay(day);
  const month = getDailyInputMonth(mk);
  const merged = mergeDailyInput(month[day], day, patch, "manual", now);
  saveDailyInputMonth(mk, { ...month, [day]: merged });
  return merged;
}

/** Saves Health Connect synced values for a day, preserving any manually edited field. */
export function upsertHealthConnectDay(
  day: string,
  patch: Pick<DailyInputPatch, "steps" | "sleepHours">,
  now = Date.now(),
): DailyInputEntry {
  const mk = monthKeyOfDay(day);
  const month = getDailyInputMonth(mk);
  const existing = month[day] as DailyInputEntry | undefined;
  const merged = mergeDailyInput(existing, day, patch, "health_connect", now);
  const changed =
    existing?.steps !== merged.steps ||
    existing?.sleepHours !== merged.sleepHours ||
    existing?.stepsSource !== merged.stepsSource ||
    existing?.sleepSource !== merged.sleepSource;
  if (changed) {
    saveDailyInputMonth(mk, { ...month, [day]: merged });
  }
  return merged;
}

/** Reads all daily input entries between `startMs` and `endMs` inclusive. */
export function getDailyInputsRange(startMs: number, endMs: number): DailyInputEntry[] {
  const entries: DailyInputEntry[] = [];
  for (const mk of monthKeysBetween(startMs, endMs)) {
    const month = getDailyInputMonth(mk);
    for (const entry of Object.values(month)) {
      if (typeof entry.day === "string") entries.push(entry);
    }
  }
  return entries;
}

export function clearDailyInputMonth(monthKey: string): void {
  createJsonStore<DailyInputMonth>(bucketKey(monthKey), {}).clear();
}

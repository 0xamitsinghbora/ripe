import { readStringEnum, storage } from "../../storage/mmkv";
import type { ScaleUnit } from "../../scale/units";
import { getUserLocaleInfo } from "../../units/localization";
import {
  TIME_FORMAT_KEY,
  VALID_TIME_FORMATS,
  type FirstDayOfWeek,
  type FirstDayOfWeekPreference,
  type TimeFormatPreference,
  resolveFirstDayOfWeek,
} from "../../units/temporal";

/**
 * App settings persistence (MMKV).
 */

// --- Scale unit preference ---------------------------------------------------

/**
 * Unit the user's kitchen scale is set to.
 *
 * Derived from locale rather than recognized from the display: unit glyphs are
 * tiny, vary wildly between scales, and are the least reliable thing on the
 * panel. Defaults to grams.
 */
export function getScaleUnit(): ScaleUnit {
  return getUserLocaleInfo().scaleUnit;
}

// --- First day of the week preference ----------------------------------------

const FIRST_DAY_OF_WEEK_KEY = "first_day_of_week_preference";

const VALID_FIRST_DAY_PREFERENCES: FirstDayOfWeekPreference[] = [
  "auto",
  "monday",
  "sunday",
  "saturday",
];

export function getFirstDayOfWeekPreference(): FirstDayOfWeekPreference {
  return readStringEnum(FIRST_DAY_OF_WEEK_KEY, VALID_FIRST_DAY_PREFERENCES, "auto");
}

export function setFirstDayOfWeekPreference(
  pref: FirstDayOfWeekPreference
): void {
  storage.set(FIRST_DAY_OF_WEEK_KEY, pref);
}

export function getFirstDayOfWeek(): FirstDayOfWeek {
  return resolveFirstDayOfWeek(getFirstDayOfWeekPreference());
}

// --- Time format preference (12h vs 24h) -------------------------------------

export function getTimeFormatPreference(): TimeFormatPreference {
  return readStringEnum(TIME_FORMAT_KEY, VALID_TIME_FORMATS, "auto");
}

export function setTimeFormatPreference(pref: TimeFormatPreference): void {
  storage.set(TIME_FORMAT_KEY, pref);
}

// --- Haptics -----------------------------------------------------------------

const HAPTICS_KEY = "haptics_enabled";

/** Whether taps answer with a vibration. On unless the user turned it off. */
export function getHapticsEnabled(): boolean {
  return storage.getBoolean(HAPTICS_KEY) ?? true;
}

export function setHapticsEnabled(enabled: boolean): void {
  storage.set(HAPTICS_KEY, enabled);
}

import { readStringEnum, storage } from "../../storage/mmkv";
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

// --- Theme preference --------------------------------------------------------

export type ThemePreference = "system" | "light" | "dark";

const THEME_PREFERENCE_KEY = "theme_preference";
const VALID_THEME_PREFERENCES: ThemePreference[] = ["system", "light", "dark"];

export function getThemePreference(): ThemePreference {
  return readStringEnum(THEME_PREFERENCE_KEY, VALID_THEME_PREFERENCES, "dark");
}

export function setThemePreference(pref: ThemePreference): void {
  storage.set(THEME_PREFERENCE_KEY, pref);
}

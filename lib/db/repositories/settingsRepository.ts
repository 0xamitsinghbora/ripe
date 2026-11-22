import * as SecureStore from "expo-secure-store";
import { storage } from "../../storage/mmkv";
import type { ScaleUnit } from "../../scale/units";
import { getUserLocaleInfo } from "../../units/localization";
import {
  SUPPORTED_LANGUAGES,
  type LanguagePreference,
  type SupportedLanguage,
} from "../../i18n/types";
import {
  type FirstDayOfWeek,
  type FirstDayOfWeekPreference,
  type TimeFormatPreference,
  resolveFirstDayOfWeek,
  resolveTimeFormat,
} from "../../units/temporal";

/**
 * App settings persistence.
 *
 * Non-sensitive preferences live in MMKV.
 */

// --- Legacy key cleanup ------------------------------------------------------

const LEGACY_USDA_KEY = "usda_api_key";
const LEGACY_KEY_CLEANED = "usda_key_cleaned";

/**
 * Deletes the orphaned USDA API key from the OS keychain, once.
 * Call on app launch; the flag prevents re-hitting SecureStore every start.
 */
export async function cleanLegacyApiKey(): Promise<void> {
  if (storage.getBoolean(LEGACY_KEY_CLEANED)) return;
  try {
    await SecureStore.deleteItemAsync(LEGACY_USDA_KEY);
  } catch {
    // Key may not exist — that's fine.
  }
  storage.set(LEGACY_KEY_CLEANED, true);
}

// --- Non-sensitive preferences (MMKV) ----------------------------------------

const SUPPORT_EMAIL_KEY = "support_email";

export function getSupportEmail(): string | null {
  return storage.getString(SUPPORT_EMAIL_KEY) ?? null;
}

export function setSupportEmail(email: string): void {
  storage.set(SUPPORT_EMAIL_KEY, email);
}

// --- Scale unit preference ---------------------------------------------------

/**
 * Unit the user's kitchen scale is set to.
 *
 * Read from a stored preference rather than recognized from the display: unit
 * glyphs are tiny, vary wildly between scales, and are the least reliable thing
 * on the panel. Defaults to locale-appropriate unit (oz in USA, g in India & metric).
 */

const SCALE_UNIT_KEY = "scale_unit";

const VALID_SCALE_UNITS: ScaleUnit[] = ["g", "kg", "oz", "lb", "ml", "floz"];

export function getScaleUnit(): ScaleUnit {
  const stored = storage.getString(SCALE_UNIT_KEY);
  if (stored && VALID_SCALE_UNITS.includes(stored as ScaleUnit)) {
    return stored as ScaleUnit;
  }
  return getUserLocaleInfo().scaleUnit;
}

export function setScaleUnit(unit: ScaleUnit): void {
  storage.set(SCALE_UNIT_KEY, unit);
}

// --- Language preference -----------------------------------------------------

const USER_LANGUAGE_KEY = "user_language";

export function getUserLanguage(): LanguagePreference {
  const stored = storage.getString(USER_LANGUAGE_KEY);
  if (stored && (stored === "system" || stored in SUPPORTED_LANGUAGES)) {
    return stored as LanguagePreference;
  }
  return "system";
}

export function setUserLanguage(language: LanguagePreference): void {
  storage.set(USER_LANGUAGE_KEY, language);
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
  const stored = storage.getString(FIRST_DAY_OF_WEEK_KEY);
  if (
    stored &&
    VALID_FIRST_DAY_PREFERENCES.includes(stored as FirstDayOfWeekPreference)
  ) {
    return stored as FirstDayOfWeekPreference;
  }
  return "auto";
}

export function setFirstDayOfWeekPreference(
  pref: FirstDayOfWeekPreference
): void {
  storage.set(FIRST_DAY_OF_WEEK_KEY, pref);
}

export function getFirstDayOfWeek(countryCode?: string): FirstDayOfWeek {
  const pref = getFirstDayOfWeekPreference();
  return resolveFirstDayOfWeek(pref, countryCode);
}

// --- Time format preference (12h vs 24h) -------------------------------------

const TIME_FORMAT_KEY = "time_format_preference";

const VALID_TIME_FORMATS: TimeFormatPreference[] = ["auto", "12h", "24h"];

export function getTimeFormatPreference(): TimeFormatPreference {
  const stored = storage.getString(TIME_FORMAT_KEY);
  if (stored && VALID_TIME_FORMATS.includes(stored as TimeFormatPreference)) {
    return stored as TimeFormatPreference;
  }
  return "auto";
}

export function setTimeFormatPreference(pref: TimeFormatPreference): void {
  storage.set(TIME_FORMAT_KEY, pref);
}

export function getTimeFormat(countryCode?: string): "12h" | "24h" {
  const pref = getTimeFormatPreference();
  return resolveTimeFormat(pref, countryCode);
}

import * as Localization from "expo-localization";
import { addDays, startOfWeek } from "date-fns";
import { storage } from "../storage/mmkv";
import { detectUserCountry } from "./countries";

export type FirstDayOfWeek = 0 | 1 | 6; // 0 = Sunday, 1 = Monday, 6 = Saturday
export type FirstDayOfWeekPreference = "auto" | "monday" | "sunday" | "saturday";
export type TimeFormatPreference = "auto" | "12h" | "24h";

/**
 * Countries where Saturday is traditionally the first day of the working week
 * (predominantly Middle East and North Africa).
 */
export const SATURDAY_FIRST_DAY_COUNTRIES = new Set([
  "SA", // Saudi Arabia
  "AE", // United Arab Emirates
  "EG", // Egypt
  "QA", // Qatar
  "KW", // Kuwait
  "OM", // Oman
  "BH", // Bahrain
  "JO", // Jordan
  "IQ", // Iraq
  "SY", // Syria
  "YE", // Yemen
  "DZ", // Algeria
  "LY", // Libya
  "MA", // Morocco
  "SD", // Sudan
  "TN", // Tunisia
  "AF", // Afghanistan
  "IR", // Iran
]);

/**
 * Countries where Sunday is traditionally the first day of the week
 * (United States, Canada, Japan, India, etc.).
 */
export const SUNDAY_FIRST_DAY_COUNTRIES = new Set([
  "US", // United States
  "CA", // Canada
  "JP", // Japan
  "IN", // India
  "IL", // Israel
  "KR", // South Korea
  "TW", // Taiwan
  "PH", // Philippines
  "CO", // Colombia
  "PE", // Peru
  "MX", // Mexico
  "HK", // Hong Kong
  "SG", // Singapore
  "TH", // Thailand
  "PK", // Pakistan
  "BD", // Bangladesh
  "NP", // Nepal
  "ZA", // South Africa
  "BR", // Brazil
]);

/**
 * Countries where 12-hour clock (AM/PM) is the primary cultural standard.
 * Most of the rest of the world (Europe, Latin America, etc.) uses 24-hour clock.
 */
export const TWELVE_HOUR_COUNTRIES = new Set([
  "US", // United States
  "GB", // United Kingdom
  "CA", // Canada
  "AU", // Australia
  "NZ", // New Zealand
  "IN", // India
  "PH", // Philippines
  "IE", // Ireland
  "MX", // Mexico
  "MY", // Malaysia
  "SG", // Singapore
  "PK", // Pakistan
  "BD", // Bangladesh
  "EG", // Egypt
  "SA", // Saudi Arabia
  "AE", // United Arab Emirates
  "KW", // Kuwait
  "QA", // Qatar
  "NG", // Nigeria
  "GH", // Ghana
  "KE", // Kenya
  "ZA", // South Africa
]);

/**
 * Determines the country code from provided parameter, profile storage, or device locale.
 */
function resolveCountryCode(explicitCountry?: string): string {
  if (explicitCountry?.trim()) {
    return explicitCountry.trim().toUpperCase();
  }
  try {
    const rawProfile = storage.getString("profile_data");
    if (rawProfile) {
      const parsed = JSON.parse(rawProfile) as { country?: unknown } | null;
      if (typeof parsed?.country === "string" && parsed.country) {
        return parsed.country.toUpperCase();
      }
    }
  } catch {
    // Ignore parse error and fall back
  }
  return detectUserCountry().code.toUpperCase();
}

/**
 * Returns default first day of week (0=Sunday, 1=Monday, 6=Saturday)
 * based on country conventions.
 */
export function getDefaultFirstDayOfWeek(countryCode?: string): FirstDayOfWeek {
  const code = resolveCountryCode(countryCode);
  if (SATURDAY_FIRST_DAY_COUNTRIES.has(code)) {
    return 6;
  }
  if (SUNDAY_FIRST_DAY_COUNTRIES.has(code)) {
    return 0;
  }
  // Default to Monday (1) per ISO 8601 standard for Europe, Australia, etc.
  return 1;
}

/**
 * Resolves the active first day of week given a user preference override and optional country.
 */
export function resolveFirstDayOfWeek(
  preference: FirstDayOfWeekPreference = "auto",
  countryCode?: string
): FirstDayOfWeek {
  if (preference === "monday") return 1;
  if (preference === "sunday") return 0;
  if (preference === "saturday") return 6;
  return getDefaultFirstDayOfWeek(countryCode);
}

/**
 * Returns human-readable label for a first day of week code.
 */
export function getFirstDayOfWeekLabel(day: FirstDayOfWeek): string {
  switch (day) {
    case 0:
      return "Sunday";
    case 1:
      return "Monday";
    case 6:
      return "Saturday";
    default:
      return "Monday";
  }
}

/**
 * Returns default time format ("12h" vs "24h") based on country conventions.
 */
export function getDefaultTimeFormat(countryCode?: string): "12h" | "24h" {
  const code = resolveCountryCode(countryCode);
  return TWELVE_HOUR_COUNTRIES.has(code) ? "12h" : "24h";
}

/**
 * Resolves active time format given user preference override and optional country.
 */
export function resolveTimeFormat(
  preference: TimeFormatPreference = "auto",
  countryCode?: string
): "12h" | "24h" {
  if (preference === "12h") return "12h";
  if (preference === "24h") return "24h";
  return getDefaultTimeFormat(countryCode);
}

/**
 * Returns active device/app language tag.
 */
function getActiveLocale(explicitLocale?: string): string {
  if (explicitLocale?.trim()) {
    return explicitLocale;
  }
  try {
    const userLang = storage.getString("user_language");
    if (userLang && userLang !== "system") {
      return userLang;
    }
  } catch {
    // Ignore
  }
  return Localization.getLocales().at(0)?.languageTag ?? "en-US";
}

/**
 * Formats a time according to regional conventions and 12/24-hour preference.
 * e.g. "8:30 PM" (US/UK/IN) or "20:30" (DE/FR/BR).
 */
export function formatTime(
  date: Date | number,
  options?: {
    locale?: string;
    format?: "12h" | "24h";
    countryCode?: string;
  }
): string {
  const d = typeof date === "number" ? new Date(date) : date;
  const locale = getActiveLocale(options?.locale);
  const hourFormat =
    options?.format ??
    resolveTimeFormat(
      (storage.getString("time_format_preference") as TimeFormatPreference | undefined) ?? "auto",
      options?.countryCode
    );

  const is12Hour = hourFormat === "12h";

  try {
    return new Intl.DateTimeFormat(locale, {
      hour: "numeric",
      minute: "2-digit",
      hour12: is12Hour,
    }).format(d);
  } catch {
    // Fallback manual formatting
    const hours = d.getHours();
    const minutes = d.getMinutes().toString().padStart(2, "0");
    if (is12Hour) {
      const h12 = hours % 12 || 12;
      const ampm = hours >= 12 ? "PM" : "AM";
      return `${h12}:${minutes} ${ampm}`;
    }
    return `${hours.toString().padStart(2, "0")}:${minutes}`;
  }
}

/**
 * Formats a relative timestamp using Intl.RelativeTimeFormat with automatic localization.
 * Displays "just now", "15 minutes ago", "yesterday", or localized equivalents
 * ("hace 15 minutos", "hier", "vor 15 Minuten", "15分前", "15 मिनट पहले").
 */
export function formatRelativeTime(
  date: Date | number,
  locale?: string
): string {
  const timestamp = typeof date === "number" ? date : date.getTime();
  const now = Date.now();
  const diffInSeconds = Math.round((timestamp - now) / 1000);
  const absDiff = Math.abs(diffInSeconds);
  const resolvedLocale = getActiveLocale(locale);

  try {
    // Older JS engines ship Intl without RelativeTimeFormat.
    if (typeof Intl !== "undefined" && "RelativeTimeFormat" in Intl) {
      const rtf = new Intl.RelativeTimeFormat(resolvedLocale, {
        numeric: "auto",
      });

      // Under 45 seconds -> "just now" / localized now
      if (absDiff < 45) {
        const lang = resolvedLocale.split("-")[0]?.toLowerCase();
        if (lang === "en") return "just now";
        return rtf.format(0, "second");
      }

      // Under 60 minutes -> "{N} minutes ago"
      if (absDiff < 3600) {
        const minutes = Math.round(diffInSeconds / 60);
        return rtf.format(minutes, "minute");
      }

      // Under 24 hours -> "{N} hours ago"
      if (absDiff < 86400) {
        const hours = Math.round(diffInSeconds / 3600);
        return rtf.format(hours, "hour");
      }

      // Under 7 days -> "yesterday" or "{N} days ago"
      if (absDiff < 604800) {
        const days = Math.round(diffInSeconds / 86400);
        return rtf.format(days, "day");
      }

      // Under 4 weeks -> "{N} weeks ago"
      const weeks = Math.round(diffInSeconds / 604800);
      if (Math.abs(weeks) < 4) {
        return rtf.format(weeks, "week");
      }
    }
  } catch {
    // Fall back to standard format
  }

  // Fallback if Intl.RelativeTimeFormat fails or time > 4 weeks
  if (absDiff < 60) return "just now";
  if (absDiff < 3600) return `${Math.round(absDiff / 60)}m ago`;
  if (absDiff < 86400) return `${Math.round(absDiff / 3600)}h ago`;
  const days = Math.round(absDiff / 86400);
  if (days === 1) return "yesterday";
  if (days < 7) return `${days}d ago`;

  return formatLocalDate(timestamp, { month: "short", day: "numeric" }, resolvedLocale);
}

/**
 * Formats a localized date using Intl.DateTimeFormat.
 */
export function formatLocalDate(
  date: Date | number,
  options?: Intl.DateTimeFormatOptions,
  locale?: string
): string {
  const d = typeof date === "number" ? new Date(date) : date;
  const resolvedLocale = getActiveLocale(locale);
  try {
    return new Intl.DateTimeFormat(
      resolvedLocale,
      options ?? { year: "numeric", month: "long", day: "numeric" }
    ).format(d);
  } catch {
    return d.toLocaleDateString();
  }
}

/**
 * Formats combined date and time in localized format.
 */
export function formatLocalDateTime(
  date: Date | number,
  locale?: string
): string {
  const d = typeof date === "number" ? new Date(date) : date;
  const dateStr = formatLocalDate(d, { month: "short", day: "numeric" }, locale);
  const timeStr = formatTime(d, { locale });
  return `${dateStr}, ${timeStr}`;
}

/**
 * Calculates the day index in week (0 to 6) for a given date,
 * aligned with the active first day of the week.
 */
export function getDayIndexInWeek(
  date: Date,
  weekStartsOn: FirstDayOfWeek = resolveFirstDayOfWeek()
): number {
  return (date.getDay() - weekStartsOn + 7) % 7;
}

/**
 * Generates an array of 7 Date objects representing the week starting from weekStartsOn.
 */
export function getWeekDays(
  baseDate: Date = new Date(),
  weekStartsOn: FirstDayOfWeek = resolveFirstDayOfWeek()
): Date[] {
  const start = startOfWeek(baseDate, { weekStartsOn });
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

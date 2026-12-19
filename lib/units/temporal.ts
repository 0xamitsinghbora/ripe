import { readStringEnum } from "../storage/mmkv";

export type FirstDayOfWeek = 0 | 1 | 6; // 0 = Sunday, 1 = Monday, 6 = Saturday
export type FirstDayOfWeekPreference = "auto" | "monday" | "sunday" | "saturday";
export type TimeFormatPreference = "auto" | "12h" | "24h";

export const TIME_FORMAT_KEY = "time_format_preference";
export const VALID_TIME_FORMATS: TimeFormatPreference[] = ["auto", "12h", "24h"];

const ENGLISH_LOCALE = "en-IN";

/** Default first day of week in India (Sunday = 0). */
export function getDefaultFirstDayOfWeek(): FirstDayOfWeek {
  return 0;
}

/** Resolves the active first day of week given a user preference override. */
export function resolveFirstDayOfWeek(
  preference: FirstDayOfWeekPreference = "auto"
): FirstDayOfWeek {
  if (preference === "monday") return 1;
  if (preference === "sunday") return 0;
  if (preference === "saturday") return 6;
  return getDefaultFirstDayOfWeek();
}

/** Default time format in India (12-hour clock). */
export function getDefaultTimeFormat(): "12h" | "24h" {
  return "12h";
}

/** Resolves active time format given a user preference override. */
export function resolveTimeFormat(
  preference: TimeFormatPreference = "auto"
): "12h" | "24h" {
  if (preference === "12h") return "12h";
  if (preference === "24h") return "24h";
  return getDefaultTimeFormat();
}

/**
 * Formats a time according to 12/24-hour preference.
 * e.g. "8:30 PM" (12h) or "20:30" (24h).
 */
export function formatTime(
  date: Date | number,
  options?: {
    locale?: string;
    format?: "12h" | "24h";
    /** For a moment less than a minute or two away. */
    seconds?: boolean;
  }
): string {
  const d = typeof date === "number" ? new Date(date) : date;
  const locale = options?.locale?.trim() || ENGLISH_LOCALE;
  const hourFormat =
    options?.format ??
    resolveTimeFormat(
      readStringEnum(TIME_FORMAT_KEY, VALID_TIME_FORMATS, "auto")
    );

  const is12Hour = hourFormat === "12h";

  try {
    return new Intl.DateTimeFormat(locale, {
      hour: "numeric",
      minute: "2-digit",
      ...(options?.seconds ? { second: "2-digit" } : {}),
      hour12: is12Hour,
    }).format(d);
  } catch {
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

/** Formats an English date using Intl.DateTimeFormat. */
export function formatLocalDate(
  date: Date | number,
  options?: Intl.DateTimeFormatOptions,
  locale?: string
): string {
  const d = typeof date === "number" ? new Date(date) : date;
  const resolvedLocale = locale?.trim() || ENGLISH_LOCALE;
  try {
    return new Intl.DateTimeFormat(
      resolvedLocale,
      options ?? { year: "numeric", month: "long", day: "numeric" }
    ).format(d);
  } catch {
    return d.toLocaleDateString(ENGLISH_LOCALE);
  }
}

/** Milliseconds in one 60-second minute. */
export const MINUTE_MS = 60 * 1000;

/** Milliseconds in one 60-minute hour. */
export const HOUR_MS = 60 * MINUTE_MS;

/** Milliseconds in one 24-hour day. */
export const DAY_MS = 24 * HOUR_MS;

/** Milliseconds in one 7-day week. */
export const WEEK_MS = 7 * DAY_MS;

export const DAYS_PER_MONTH = 30;

export const KG_PER_LB = 0.45359237;
const LB_PER_KG = 1 / KG_PER_LB;

export function kgToLbs(kg: number): number {
  return kg * LB_PER_KG;
}

export function lbsToKg(lbs: number): number {
  return lbs * KG_PER_LB;
}

/** Rounds a number to 1 decimal place. */
export function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

/**
 * "1,850". The app is in English and writes decimals with a point, so every
 * phone gets the same separators, whatever its language.
 */
export function formatNumber(value: number): string {
  return value.toLocaleString("en-US");
}

/** A whole number with thousands separators. */
export function formatInteger(value: number): string {
  return formatNumber(Math.round(value));
}

/** A whole amount of money: "₹1,20,000" in rupees, "¥120,000" in any other currency. */
export function formatMoneyWhole(currencySymbol: string, amount: number): string {
  return `${currencySymbol}${Math.round(amount).toLocaleString(currencySymbol.trim() === "₹" ? "en-IN" : "en-US")}`;
}

/** Clamps `value` between `min` and `max` inclusive. */
export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/** Rounds and clamps `value` into `[min, max]`, returning `fallback` for non-finite inputs. */
export function clampInt(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.round(value)));
}

/** Encodes raw bytes as lowercase hexadecimal. */
export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Formats epoch milliseconds as a local `YYYY-MM-DD` calendar key. */
export function localDayKey(ms: number): string {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = d.getMonth() + 1;
  const day = d.getDate();
  return `${y}-${m < 10 ? "0" : ""}${m}-${day < 10 ? "0" : ""}${day}`;
}

/** Stack-safe minimum over a numeric iterable (returns `initial` when empty). */
export function minOf(values: readonly number[], initial = Infinity): number {
  let out = initial;
  for (const v of values) {
    if (v < out) out = v;
  }
  return out;
}

/** Stack-safe maximum over a numeric iterable (returns `initial` when empty). */
export function maxOf(values: readonly number[], initial = -Infinity): number {
  let out = initial;
  for (const v of values) {
    if (v > out) out = v;
  }
  return out;
}

/** Escapes special regular-expression characters so a literal string matches safely. */
export function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Arithmetic median of a non-empty numeric array (0 when empty). */
export function median(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** Parses a decimal string accepting both `.` and `,` as decimal separator. */
export function parseLocaleFloat(raw: string): number {
  return parseFloat(raw.trim().replace(",", "."));
}

/** Normalizes a food or label string for case-insensitive, whitespace-collapsed matching. */
export function normalizeName(name: string): string {
  return name.toLowerCase().trim().replace(/\s+/g, " ");
}

/** Capitalizes the first character of each space-delimited word. */
export function titleCase(text: string): string {
  return text
    .split(" ")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

/** FNV-1a 32-bit hash returning an unsigned integer. */
export function fnv1a32(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

const M_PER_IN = 0.0254;
export function inToM(inches: number): number {
  return inches * M_PER_IN;
}
export function mToIn(meters: number): number {
  return meters / M_PER_IN;
}

export function getAge(birthDate: Date, now = new Date()): number {
  let age = now.getFullYear() - birthDate.getFullYear();
  const month = now.getMonth() - birthDate.getMonth();
  if (month < 0 || (month === 0 && now.getDate() < birthDate.getDate())) {
    age--;
  }
  return age;
}

const DEFAULT_DAY_ROLLOVER_MINUTES = 0;
const MAX_DAY_ROLLOVER_MINUTES = 12 * 60;

/** Clamps a day-rollover offset into `[0, 720]` integer minutes after midnight. */
export function clampDayRolloverMinutes(minutes?: number): number {
  if (typeof minutes !== "number" || !Number.isFinite(minutes)) return DEFAULT_DAY_ROLLOVER_MINUTES;
  return Math.max(0, Math.min(MAX_DAY_ROLLOVER_MINUTES, Math.round(minutes)));
}

/** Local midnight of the waking day `ms` falls on (`rolloverMinutes` shifts midnight later, e.g. 360 = 06:00 AM). */
export function dayOf(ms: number, rolloverMinutes = 0): number {
  const offset = clampDayRolloverMinutes(rolloverMinutes);
  return new Date(ms - offset * 60_000).setHours(0, 0, 0, 0);
}

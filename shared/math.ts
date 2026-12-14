/** Milliseconds in one 60-minute hour. */
export const HOUR_MS = 60 * 60 * 1000;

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

/** Rounds a number and formats it with locale thousands separators. */
export function formatInteger(value: number): string {
  return Math.round(value).toLocaleString();
}

/** Clamps `value` between `min` and `max` inclusive. */
export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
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

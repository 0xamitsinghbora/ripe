import { clamp } from "@/shared/math";

export type DateParts = {
  year: number;
  month: number; // 0..11
  day: number; // 1..31
};

export const MAX_EVENT_YEARS_AHEAD = 2;
const DEFAULT_MONTHS_AHEAD = 3;

export function daysInMonth(year: number, month: number): number {
  return new Date(year, month + 1, 0).getDate();
}

/** Earliest selectable future event date: tomorrow in local time. */
export function minEventDate(now = new Date()): DateParts {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return { year: d.getFullYear(), month: d.getMonth(), day: d.getDate() };
}

/** Latest selectable future event date: 2 years from this year, Dec 31. */
export function maxEventDate(now = new Date()): DateParts {
  return { year: now.getFullYear() + MAX_EVENT_YEARS_AHEAD, month: 11, day: 31 };
}

/** Default initial date: 3 months from today, clamped to that month's days. */
export function defaultEventDate(now = new Date()): DateParts {
  const targetMonthIndex = now.getMonth() + DEFAULT_MONTHS_AHEAD;
  const year = now.getFullYear() + Math.floor(targetMonthIndex / 12);
  const month = targetMonthIndex % 12;
  const day = Math.min(now.getDate(), daysInMonth(year, month));
  return clampEventDate({ year, month, day }, now);
}

export function datePartsToTimestamp({ year, month, day }: DateParts): number {
  return new Date(year, month, day).getTime();
}

export function timestampToDateParts(ts: number): DateParts {
  const d = new Date(ts);
  return { year: d.getFullYear(), month: d.getMonth(), day: d.getDate() };
}

function compareParts(a: DateParts, b: DateParts): number {
  if (a.year !== b.year) return a.year - b.year;
  if (a.month !== b.month) return a.month - b.month;
  return a.day - b.day;
}

export function clampEventDate(parts: DateParts, now = new Date()): DateParts {
  const min = minEventDate(now);
  const max = maxEventDate(now);
  const year = clamp(parts.year, min.year, max.year);
  const month = clamp(parts.month, 0, 11);
  const day = clamp(parts.day, 1, daysInMonth(year, month));
  const normalized = { year, month, day };
  if (compareParts(normalized, min) < 0) return min;
  if (compareParts(normalized, max) > 0) return max;
  return normalized;
}

/** Only valid years from tomorrow's year up to MAX_EVENT_YEARS_AHEAD. */
export function validEventYears(now = new Date()): number[] {
  const min = minEventDate(now);
  const max = maxEventDate(now);
  const years: number[] = [];
  for (let y = min.year; y <= max.year; y++) years.push(y);
  return years;
}

/** Only future months for `year` (skips past months in the current year). */
export function validEventMonths(year: number, now = new Date()): number[] {
  const min = minEventDate(now);
  const startMonth = year === min.year ? min.month : 0;
  const months: number[] = [];
  for (let m = startMonth; m <= 11; m++) months.push(m);
  return months;
}

/** Only future days for `(year, month)` (skips today and past days in the current month). */
export function validEventDays(year: number, month: number, now = new Date()): number[] {
  const min = minEventDate(now);
  const startDay = year === min.year && month === min.month ? min.day : 1;
  const total = daysInMonth(year, month);
  const days: number[] = [];
  for (let d = startDay; d <= total; d++) days.push(d);
  return days;
}

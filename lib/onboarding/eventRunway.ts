import { WEEK_MS } from "@/shared/math";

/** A steady loss most people can hold, kg a week. */
const SAFE_KG_PER_WEEK = 0.5;

/** What fits between now and a big day: whole weeks, and the weight that can safely go in them. */
export function eventRunway(eventDate: number, now: number): { weeks: number; safeKg: number } {
  const weeks = Math.max(0, Math.round((eventDate - now) / WEEK_MS));
  return { weeks, safeKg: Math.floor(weeks * SAFE_KG_PER_WEEK) };
}

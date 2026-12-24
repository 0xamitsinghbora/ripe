import type { DailyInputEntry, DailyInputSource } from "@/shared/domain";

export type DailyInputPatch = {
  steps?: number;
  sleepHours?: number;
  stress?: 1 | 2 | 3 | 4 | 5;
};

export function monthKeyOfDay(day: string): string {
  return day.slice(0, 7);
}

export function dayKeyFromDate(date: Date | number): string {
  const d = typeof date === "number" ? new Date(date) : date;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function clampSteps(value: number): number {
  return Math.max(0, Math.min(150_000, Math.round(value)));
}

export function clampSleepHours(value: number): number {
  return Math.max(0, Math.min(24, Math.round(value * 10) / 10));
}

/** Pure merge honoring manual-over-Health-Connect precedence per field & day. */
export function mergeDailyInput(
  existing: DailyInputEntry | undefined,
  day: string,
  patch: DailyInputPatch,
  source: DailyInputSource,
  now = Date.now(),
): DailyInputEntry {
  const next: DailyInputEntry = existing
    ? { ...existing, day, updatedAt: now }
    : { day, updatedAt: now };

  if (patch.steps !== undefined) {
    const canWriteSteps = source === "manual" || next.stepsSource !== "manual";
    if (canWriteSteps) {
      next.steps = clampSteps(patch.steps);
      next.stepsSource = source;
    }
  }

  if (patch.sleepHours !== undefined) {
    const canWriteSleep = source === "manual" || next.sleepSource !== "manual";
    if (canWriteSleep) {
      next.sleepHours = clampSleepHours(patch.sleepHours);
      next.sleepSource = source;
    }
  }

  if (patch.stress !== undefined) {
    next.stress = patch.stress;
  }

  return next;
}

/** Returns all YYYY-MM month keys from `startMs` through `endMs` (inclusive). */
export function monthKeysBetween(startMs: number, endMs: number): string[] {
  const start = new Date(startMs);
  const end = new Date(endMs);
  const keys: string[] = [];
  let y = start.getFullYear();
  let m = start.getMonth();
  const endY = end.getFullYear();
  const endM = end.getMonth();
  while (y < endY || (y === endY && m <= endM)) {
    keys.push(`${y}-${String(m + 1).padStart(2, "0")}`);
    m += 1;
    if (m === 12) {
      m = 0;
      y += 1;
    }
  }
  return keys;
}

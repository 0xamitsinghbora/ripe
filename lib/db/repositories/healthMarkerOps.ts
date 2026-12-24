import type { HealthMarkerEntry, HealthMarkerKey } from "@/shared/domain";
import { HEALTH_MARKER_META, validateHealthMarkerValue } from "@/shared/progress/healthMarkers";

export const MAX_HEALTH_MARKERS = 1000;
export const MAX_HEALTH_MARKER_NOTE_LEN = 240;

/**
 * Validates and constructs a `HealthMarkerEntry` (pure, testable without MMKV).
 */
export function buildHealthMarkerEntry(input: {
  id: string;
  key: HealthMarkerKey;
  value: number;
  at?: number;
  note?: string;
  now?: number;
}): { ok: true; entry: HealthMarkerEntry } | { ok: false; message: string } {
  const checked = validateHealthMarkerValue(input.key, input.value);
  if (!checked.ok) return checked;
  const trimmedNote = input.note?.trim().slice(0, MAX_HEALTH_MARKER_NOTE_LEN);
  const entry: HealthMarkerEntry = {
    id: input.id,
    key: input.key,
    value: checked.value,
    unit: HEALTH_MARKER_META[input.key].unit,
    at: input.at ?? input.now ?? Date.now(),
    ...(trimmedNote ? { note: trimmedNote } : {}),
  };
  return { ok: true, entry };
}

/** Appends `entry`, keeps oldest→newest order, and caps at `MAX_HEALTH_MARKERS`. */
export function appendHealthMarker(
  existing: readonly HealthMarkerEntry[],
  entry: HealthMarkerEntry,
  maxEntries = MAX_HEALTH_MARKERS,
): HealthMarkerEntry[] {
  return [...existing, entry].sort((a, b) => a.at - b.at).slice(-maxEntries);
}

/** Removes the entry with `id`, returning a new array. */
export function deleteHealthMarkerById(
  existing: readonly HealthMarkerEntry[],
  id: string,
): HealthMarkerEntry[] {
  return existing.filter((e) => e.id !== id);
}

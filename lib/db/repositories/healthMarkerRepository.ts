import { createJsonStore } from "@/lib/storage/mmkv";
import generateId from "@/lib/db/id";
import type { HealthMarkerEntry, HealthMarkerKey } from "@/shared/domain";
import { HEALTH_MARKER_META, validateHealthMarkerValue } from "@/shared/progress/healthMarkers";

export const HEALTH_MARKERS_KEY = "health_markers";
export const MAX_HEALTH_MARKERS = 1000;

const store = createJsonStore<HealthMarkerEntry[]>(HEALTH_MARKERS_KEY, []);

export function getHealthMarkers(): HealthMarkerEntry[] {
  const raw = store.get();
  if (!Array.isArray(raw)) return [];
  return raw;
}

export function addHealthMarker(input: {
  key: HealthMarkerKey;
  value: number;
  at?: number;
  note?: string;
}): { ok: true; entry: HealthMarkerEntry } | { ok: false; message: string } {
  const checked = validateHealthMarkerValue(input.key, input.value);
  if (!checked.ok) return checked;
  const trimmedNote = input.note?.trim().slice(0, 240);
  const entry: HealthMarkerEntry = {
    id: generateId(),
    key: input.key,
    value: checked.value,
    unit: HEALTH_MARKER_META[input.key].unit,
    at: input.at ?? Date.now(),
    ...(trimmedNote ? { note: trimmedNote } : {}),
  };
  const next = [...getHealthMarkers(), entry].sort((a, b) => a.at - b.at).slice(-MAX_HEALTH_MARKERS);
  store.save(next);
  return { ok: true, entry };
}

export function removeHealthMarker(id: string): void {
  store.save(getHealthMarkers().filter((e) => e.id !== id));
}

export const resetHealthMarkers = store.clear;

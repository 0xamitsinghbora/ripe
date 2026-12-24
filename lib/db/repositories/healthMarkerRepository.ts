import { createJsonStore } from "@/lib/storage/mmkv";
import generateId from "@/lib/db/id";
import type { HealthMarkerEntry, HealthMarkerKey } from "@/shared/domain";
import {
  appendHealthMarker,
  buildHealthMarkerEntry,
  deleteHealthMarkerById,
  MAX_HEALTH_MARKERS,
} from "./healthMarkerOps";

export const HEALTH_MARKERS_KEY = "health_markers";
export { MAX_HEALTH_MARKERS };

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
  const built = buildHealthMarkerEntry({ id: generateId(), ...input });
  if (!built.ok) return built;
  store.save(appendHealthMarker(getHealthMarkers(), built.entry, MAX_HEALTH_MARKERS));
  return { ok: true, entry: built.entry };
}

export function removeHealthMarker(id: string): void {
  store.save(deleteHealthMarkerById(getHealthMarkers(), id));
}

export function restoreHealthMarker(entry: HealthMarkerEntry): void {
  const existing = getHealthMarkers().filter((e) => e.id !== entry.id);
  store.save(appendHealthMarker(existing, entry, MAX_HEALTH_MARKERS));
}

export const resetHealthMarkers = store.clear;

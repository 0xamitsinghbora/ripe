import type { SkinCheckInSummary, SkinObservations, SkinPhotoZone } from "@/shared/api";
import type { SkinReactionKind } from "@/shared/skin/skinRoutine";

export type SkinReactionEntry = {
  id: string;
  dateKey: string;
  kind: SkinReactionKind;
  pausedActive: string | null;
  note?: string;
  createdAt: string;
};

export type SkinLocalTimelineEntry = {
  checkInId: string;
  localUri: string;
  zone: SkinPhotoZone;
  createdAt: string;
  summary?: string;
  observations?: SkinObservations;
};

const EMPTY_OBSERVATIONS: SkinObservations = {
  oiliness: "none",
  dryness: "none",
  visibleBreakouts: "none",
  redness: "none",
  unevenTone: "none",
};

export const SKIN_MAX_REACTIONS = 50;
export const SKIN_MAX_LOCAL_TIMELINE = 50;
export const SKIN_MAX_PENDING_DELETES = 50;

/** Deduplicates and caps IDs queued for remote deletion once back online. */
export function enqueuePendingDeleteIds(
  existing: readonly string[],
  ids: readonly string[],
): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const id of [...ids, ...existing]) {
    const trimmed = id.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    out.push(trimmed);
    if (out.length >= SKIN_MAX_PENDING_DELETES) break;
  }
  return out;
}

/** Removes IDs that have finished deleting (or were already gone) on the server. */
export function clearPendingDeleteIds(
  existing: readonly string[],
  resolvedIds: readonly string[],
): string[] {
  if (resolvedIds.length === 0) return [...existing];
  const resolved = new Set(resolvedIds);
  return existing.filter((id) => !resolved.has(id));
}

export function appendReactionEntry(
  existing: readonly SkinReactionEntry[],
  entry: SkinReactionEntry,
): SkinReactionEntry[] {
  return [entry, ...existing].slice(0, SKIN_MAX_REACTIONS);
}

/** Inserts or updates a local check-in thumbnail entry, newest first, bounded to 50 items. */
export function upsertLocalTimelineEntry(
  existing: readonly SkinLocalTimelineEntry[],
  entry: SkinLocalTimelineEntry,
): SkinLocalTimelineEntry[] {
  if (!entry.checkInId.trim() || !entry.localUri.trim()) return [...existing];
  const rest = existing.filter((item) => item.checkInId !== entry.checkInId);
  return [entry, ...rest].slice(0, SKIN_MAX_LOCAL_TIMELINE);
}

/** Removes a deleted check-in from the local offline thumbnail cache. */
export function removeLocalTimelineEntry(
  existing: readonly SkinLocalTimelineEntry[],
  checkInId: string,
): SkinLocalTimelineEntry[] {
  return existing.filter((item) => item.checkInId !== checkInId);
}

/** Maps check-in IDs to cached local file URIs for offline/instant rendering. */
export function localTimelineUriMap(
  entries: readonly SkinLocalTimelineEntry[],
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const entry of entries) {
    if (entry.checkInId && entry.localUri) out[entry.checkInId] = entry.localUri;
  }
  return out;
}

/** Builds offline fallback check-in rows from cached on-device timeline entries. */
export function offlineCheckInsFromLocalTimeline(
  entries: readonly SkinLocalTimelineEntry[],
): SkinCheckInSummary[] {
  return entries.map((entry) => ({
    id: entry.checkInId,
    zone: entry.zone,
    progressPhotoId: null,
    observations: entry.observations ?? EMPTY_OBSERVATIONS,
    suggestedConcerns: [],
    redFlags: [],
    escalateToDerm: false,
    summary: entry.summary ?? "Saved on this device.",
    createdAt: entry.createdAt,
  }));
}

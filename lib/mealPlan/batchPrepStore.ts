import { storage } from "@/lib/storage/mmkv";
import type { BatchPrepTimeline } from "@/shared/api";

const BATCH_PREP_KEY = "meal_batch_prep_v1";
const ONE_WEEK_MS = 7 * 24 * 60 * 60 * 1000;

type StoredBatchPrep = Partial<Record<string, { timeline: BatchPrepTimeline; at: number }>>;

function readStore(): StoredBatchPrep {
  const raw = storage.getString(BATCH_PREP_KEY);
  if (!raw) return {};
  try {
    return JSON.parse(raw) as StoredBatchPrep;
  } catch {
    return {};
  }
}

export function readCachedBatchPrep(key: string, now = Date.now()): BatchPrepTimeline | null {
  const hit = readStore()[key];
  if (!hit || now - hit.at > ONE_WEEK_MS) return null;
  return hit.timeline;
}

export function writeCachedBatchPrep(key: string, timeline: BatchPrepTimeline, now = Date.now()): void {
  const entries = Object.entries({ ...readStore(), [key]: { timeline, at: now } })
    .sort((a, b) => (b[1]?.at ?? 0) - (a[1]?.at ?? 0))
    .slice(0, 6);
  storage.set(BATCH_PREP_KEY, JSON.stringify(Object.fromEntries(entries)));
}

import { createTimedCache } from "@/lib/storage/mmkv";
import { WEEK_MS } from "@/shared/math";
import type { BatchPrepTimeline } from "@/shared/api";

const cache = createTimedCache<BatchPrepTimeline>("meal_batch_prep", 6);

export function readCachedBatchPrep(key: string, now = Date.now()): BatchPrepTimeline | null {
  return cache.get(key, WEEK_MS, now);
}

export function writeCachedBatchPrep(key: string, timeline: BatchPrepTimeline, now = Date.now()): void {
  cache.set(key, timeline, now);
}

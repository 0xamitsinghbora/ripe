import { DAY_MS } from "../../../shared/math";
import { eq, lt } from "drizzle-orm";
import { first, type Db } from "../db/client";
import { lookupCache } from "../db/schema";
import type { ValkeyClient } from "./valkey";

/** A shared key-value cache in Postgres (`lookup_cache`) with optional Valkey hot-key caching. */
export type LookupCache = {
  /** The value, unless it's missing or older than `maxAgeMs`. */
  get: <T>(key: string, maxAgeMs: number) => Promise<T | null>;
  set: (key: string, value: unknown) => Promise<void>;
};

const HOT_CACHE_TTL_SEC = 3_600;
const inFlightByCache = new WeakMap<LookupCache, Map<string, Promise<unknown>>>();

/**
 * Reads `key` from `cache`, or computes it once across concurrent callers
 * (singleflight) and stores the result when `shouldCache` allows it.
 */
export async function coalesceLookup<T>(
  cache: LookupCache,
  key: string,
  maxAgeMs: number,
  compute: () => Promise<T>,
  shouldCache: (value: T) => boolean = (value) => value !== null && value !== undefined,
): Promise<T> {
  const cached = await cache.get<T>(key, maxAgeMs);
  if (cached !== null) return cached;

  let inflight = inFlightByCache.get(cache);
  if (!inflight) {
    inflight = new Map();
    inFlightByCache.set(cache, inflight);
  }
  const existing = inflight.get(key) as Promise<T> | undefined;
  if (existing) return existing;

  const task = (async () => {
    const secondCheck = await cache.get<T>(key, maxAgeMs);
    if (secondCheck !== null) return secondCheck;
    const value = await compute();
    if (shouldCache(value)) {
      await cache.set(key, value);
    }
    return value;
  })().finally(() => {
    inflight.delete(key);
  });

  inflight.set(key, task);
  return task;
}

export function createLookupCache(db: Db, valkey?: ValkeyClient | null): LookupCache {
  return {
    async get<T>(key: string, maxAgeMs: number) {
      if (valkey) {
        try {
          const hit = await valkey.get(`lookup:${key}`);
          if (hit) {
            const parsed = JSON.parse(hit) as { value: T; createdAt: number };
            if (Date.now() - parsed.createdAt <= maxAgeMs) return parsed.value;
          }
        } catch {
          // Fall through to Postgres on Valkey hiccup.
        }
      }
      const row = first(await db.select().from(lookupCache).where(eq(lookupCache.key, key)).limit(1));
      if (!row || Date.now() - row.createdAt.getTime() > maxAgeMs) return null;
      if (valkey) {
        await valkey
          .set(
            `lookup:${key}`,
            JSON.stringify({ value: row.value, createdAt: row.createdAt.getTime() }),
            "EX",
            HOT_CACHE_TTL_SEC,
          )
          .catch(() => undefined);
      }
      return row.value as T;
    },
    async set(key, value) {
      const now = new Date();
      await db
        .insert(lookupCache)
        .values({ key, value, createdAt: now })
        .onConflictDoUpdate({ target: lookupCache.key, set: { value, createdAt: now } });
      if (valkey) {
        await valkey
          .set(`lookup:${key}`, JSON.stringify({ value, createdAt: now.getTime() }), "EX", HOT_CACHE_TTL_SEC)
          .catch(() => undefined);
      }
    },
  };
}

/** Deletes expired entries from Postgres `lookup_cache` to prevent unbounded table growth. */
export async function purgeExpiredLookupCache(
  db: Db,
  maxAgeMs = 30 * DAY_MS,
  nowMs = Date.now(),
): Promise<number> {
  const cutoff = new Date(nowMs - maxAgeMs);
  const deleted = await db
    .delete(lookupCache)
    .where(lt(lookupCache.createdAt, cutoff))
    .returning({ key: lookupCache.key });
  return deleted.length;
}

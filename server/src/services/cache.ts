import { eq } from "drizzle-orm";
import { first, type Db } from "../db/client";
import { lookupCache } from "../db/schema";

/** A small key-value cache in Postgres (`lookup_cache`), shared by every device. */
export type LookupCache = {
  /** The value, unless it's missing or older than `maxAgeMs`. */
  get: <T>(key: string, maxAgeMs: number) => Promise<T | null>;
  set: (key: string, value: unknown) => Promise<void>;
};

export function createLookupCache(db: Db): LookupCache {
  return {
    async get<T>(key: string, maxAgeMs: number) {
      const row = first(await db.select().from(lookupCache).where(eq(lookupCache.key, key)).limit(1));
      if (!row || Date.now() - row.createdAt.getTime() > maxAgeMs) return null;
      return row.value as T;
    },
    async set(key, value) {
      await db
        .insert(lookupCache)
        .values({ key, value })
        .onConflictDoUpdate({ target: lookupCache.key, set: { value, createdAt: new Date() } });
    },
  };
}

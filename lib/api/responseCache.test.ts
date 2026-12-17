import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  API_CACHE_BUCKETS,
  canCacheCatalogRecipe,
  canCacheCheckInNarrative,
  canCachePlanConstraints,
  canCacheProductSwaps,
  canCacheVoiceWorkout,
  canCacheWorkoutConstraints,
  clearAllApiResponseCaches,
  coalesceInFlight,
  readCachedEntry,
  textAnalysisCacheKey,
  voiceWorkoutCacheKey,
  withClientCache,
  writeCachedEntry,
  type KeyValueStore,
} from "./responseCache";

function createMemoryStore(): KeyValueStore {
  const map = new Map<string, string>();
  return {
    getString: (k) => map.get(k),
    set: (k, v) => {
      map.set(k, v);
    },
    delete: (k) => {
      map.delete(k);
    },
  };
}

describe("client API responseCache", () => {
  test("serves cached values within TTL and expires past maxAgeMs", () => {
    const store = createMemoryStore();
    writeCachedEntry(store, API_CACHE_BUCKETS.text, "k1", { name: "Oats" }, 10, 1_000);
    assert.deepEqual(readCachedEntry(store, API_CACHE_BUCKETS.text, "k1", 500, 1_200), { name: "Oats" });
    assert.equal(readCachedEntry(store, API_CACHE_BUCKETS.text, "k1", 500, 1_600), null);
  });

  test("evicts oldest entries beyond maxEntries", () => {
    const store = createMemoryStore();
    writeCachedEntry(store, API_CACHE_BUCKETS.text, "k1", 1, 2, 100);
    writeCachedEntry(store, API_CACHE_BUCKETS.text, "k2", 2, 2, 200);
    writeCachedEntry(store, API_CACHE_BUCKETS.text, "k3", 3, 2, 300);

    assert.equal(readCachedEntry(store, API_CACHE_BUCKETS.text, "k1", 10_000, 400), null);
    assert.equal(readCachedEntry(store, API_CACHE_BUCKETS.text, "k2", 10_000, 400), 2);
    assert.equal(readCachedEntry(store, API_CACHE_BUCKETS.text, "k3", 10_000, 400), 3);
  });

  test("coalesces concurrent identical calls into one fetcher invocation", async () => {
    const store = createMemoryStore();
    let calls = 0;
    const fetcher = async () => {
      calls++;
      await new Promise((r) => setTimeout(r, 15));
      return { ok: true, calls };
    };

    const [a, b, c] = await Promise.all([
      withClientCache({ store, bucketKey: API_CACHE_BUCKETS.swaps, entryKey: "x", maxEntries: 10, fetcher }),
      withClientCache({ store, bucketKey: API_CACHE_BUCKETS.swaps, entryKey: "x", maxEntries: 10, fetcher }),
      withClientCache({ store, bucketKey: API_CACHE_BUCKETS.swaps, entryKey: "x", maxEntries: 10, fetcher }),
    ]);

    assert.equal(calls, 1);
    assert.deepEqual(a, { ok: true, calls: 1 });
    assert.deepEqual(b, a);
    assert.deepEqual(c, a);

    // Subsequent sequential call hits persistent store without calling fetcher.
    const d = await withClientCache({ store, bucketKey: API_CACHE_BUCKETS.swaps, entryKey: "x", maxEntries: 10, fetcher });
    assert.equal(calls, 1);
    assert.deepEqual(d, a);
  });

  test("skips caching when shouldCache returns false (e.g. offline/fallback replies)", async () => {
    const store = createMemoryStore();
    let calls = 0;
    const res1 = await withClientCache({
      store,
      bucketKey: API_CACHE_BUCKETS.checkin,
      entryKey: "sum",
      maxEntries: 10,
      shouldCache: canCacheCheckInNarrative,
      fetcher: () => {
        calls++;
        return Promise.resolve({ narrative: "Fallback text", generatedByModel: false });
      },
    });
    assert.equal(res1.generatedByModel, false);
    assert.equal(readCachedEntry(store, API_CACHE_BUCKETS.checkin, "sum"), null);

    const res2 = await withClientCache({
      store,
      bucketKey: API_CACHE_BUCKETS.checkin,
      entryKey: "sum",
      maxEntries: 10,
      shouldCache: canCacheCheckInNarrative,
      fetcher: () => {
        calls++;
        return Promise.resolve({ narrative: "AI text", generatedByModel: true });
      },
    });
    assert.equal(calls, 2);
    assert.equal(res2.generatedByModel, true);
    assert.deepEqual(readCachedEntry(store, API_CACHE_BUCKETS.checkin, "sum"), res2);
  });

  test("coalesceInFlight deduplicates concurrent non-persisted calls and clears after failure", async () => {
    const store = createMemoryStore();
    let attempt = 0;
    await assert.rejects(
      Promise.all([
        coalesceInFlight(store, "op", async () => {
          attempt++;
          await new Promise((r) => setTimeout(r, 10));
          throw new Error("boom");
        }),
        coalesceInFlight(store, "op", () => {
          attempt++;
          return Promise.resolve("should not run");
        }),
      ]),
      /boom/,
    );
    assert.equal(attempt, 1);

    const recovered = await coalesceInFlight(store, "op", () => {
      attempt++;
      return Promise.resolve("ok");
    });
    assert.equal(attempt, 2);
    assert.equal(recovered, "ok");
  });

  test("cache keys normalize text and isolate personal context changes", () => {
    const k1 = textAnalysisCacheKey({ description: "  2 Eggs  and Toast " });
    const k2 = textAnalysisCacheKey({ description: "2 eggs and toast" });
    const k3 = textAnalysisCacheKey({
      description: "2 eggs and toast",
      personal: { portions: { toast: 45 } },
    });
    assert.equal(k1, k2);
    assert.notEqual(k1, k3);

    const v1 = voiceWorkoutCacheKey({ transcript: "3x10 bench", preferred_unit: "kg", workout_date: "2026-12-01" });
    const v2 = voiceWorkoutCacheKey({ transcript: "  3X10   Bench ", preferred_unit: "kg", workout_date: "2026-12-17" });
    assert.equal(v1, v2);
  });

  test("model-only cache predicates reject fallback payloads", () => {
    assert.equal(canCacheProductSwaps({ swaps: [{ name: "Chana", why: "More protein" }], generatedByModel: false }), false);
    assert.equal(canCacheProductSwaps({ swaps: [], generatedByModel: true }), false);
    assert.equal(canCacheProductSwaps({ swaps: [{ name: "Chana", why: "More protein" }], generatedByModel: true }), true);
    assert.equal(canCachePlanConstraints({ avoidFoods: [], summary: "ok", generatedByModel: false }), false);
    assert.equal(canCacheWorkoutConstraints({ injuries: [], formCues: [], summary: "ok", generatedByModel: true }), true);
    assert.equal(canCacheVoiceWorkout({ workout_date: "2026-12-17", overall_notes: null, exercises: [], ambiguities: [], generatedByModel: true }), false);
    assert.equal(
      canCacheCatalogRecipe({
        generatedByModel: true,
        recipe: {
          id: "r1",
          name: "Dal",
          source: "craving_generated",
          prepMinutes: 5,
          cookMinutes: 10,
          ingredients: [
            {
              name: "toor dal",
              amount: "50 g",
              scalingType: "linear",
            },
          ],
          steps: ["Cook"],
          tips: [],
          averageRating: 0,
          ratingCount: 0,
        },
      }),
      true,
    );
  });

  test("clearAllApiResponseCaches removes all API cache buckets", () => {
    const store = createMemoryStore();
    for (const bucket of Object.values(API_CACHE_BUCKETS)) {
      writeCachedEntry(store, bucket, "item", { ok: true }, 10);
    }
    clearAllApiResponseCaches(store);
    for (const bucket of Object.values(API_CACHE_BUCKETS)) {
      assert.equal(store.getString(bucket), undefined);
    }
  });
});

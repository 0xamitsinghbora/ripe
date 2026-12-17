import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { coalesceLookup, type LookupCache } from "../src/services/cache";

function memoryCache(): LookupCache & { gets: number; sets: number } {
  const store = new Map<string, unknown>();
  return {
    gets: 0,
    sets: 0,
    get<T>(key: string) {
      this.gets++;
      return Promise.resolve((store.get(key) as T | undefined) ?? null);
    },
    set(key: string, value: unknown) {
      this.sets++;
      store.set(key, value);
      return Promise.resolve();
    },
  };
}

describe("coalesceLookup", () => {
  test("deduplicates concurrent uncached computations and persists once", async () => {
    const cache = memoryCache();
    let computeCount = 0;

    const results = await Promise.all([
      coalesceLookup(cache, "k1", 60_000, async () => {
        computeCount++;
        await new Promise((r) => setTimeout(r, 15));
        return { answer: 42 };
      }),
      coalesceLookup(cache, "k1", 60_000, () => {
        computeCount++;
        return Promise.resolve({ answer: 99 });
      }),
    ]);

    assert.equal(computeCount, 1);
    assert.equal(cache.sets, 1);
    assert.deepEqual(results, [{ answer: 42 }, { answer: 42 }]);

    const cached = await coalesceLookup(cache, "k1", 60_000, () => {
      computeCount++;
      return Promise.resolve({ answer: 0 });
    });
    assert.equal(computeCount, 1);
    assert.deepEqual(cached, { answer: 42 });
  });

  test("does not cache values rejected by shouldCache", async () => {
    const cache = memoryCache();
    let computeCount = 0;

    const first = await coalesceLookup(
      cache,
      "k2",
      60_000,
      () => {
        computeCount++;
        return Promise.resolve(null as string | null);
      },
      (v) => v !== null,
    );
    assert.equal(first, null);
    assert.equal(cache.sets, 0);

    const second = await coalesceLookup(
      cache,
      "k2",
      60_000,
      () => {
        computeCount++;
        return Promise.resolve<string | null>("ok");
      },
      (v) => v !== null,
    );
    assert.equal(second, "ok");
    assert.equal(computeCount, 2);
    assert.equal(cache.sets, 1);
  });
});

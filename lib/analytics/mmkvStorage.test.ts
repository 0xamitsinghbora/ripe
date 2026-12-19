import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { StorageLike } from "@/lib/storage/migrations";
import {
  clearFirstFoodLogRecorded,
  createPostHogMmkvStorage,
  hasRecordedFirstFoodLog,
  markFirstFoodLogRecorded,
  readAnalyticsOptOut,
  writeAnalyticsOptOut,
} from "./mmkvStorage";

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string | number | boolean>();
  return {
    getString(key) {
      const val = map.get(key);
      return typeof val === "string" ? val : undefined;
    },
    getNumber(key) {
      const val = map.get(key);
      return typeof val === "number" ? val : undefined;
    },
    set(key, value) {
      map.set(key, value);
    },
    delete(key) {
      map.delete(key);
    },
  };
}

describe("lib/analytics/mmkvStorage", () => {
  it("stores and reads PostHog keys under a namespaced prefix", () => {
    const store = createMemoryStorage();
    const adapter = createPostHogMmkvStorage(store);

    assert.equal(adapter.getItem("distinct_id"), null);
    adapter.setItem("distinct_id", "anon-123");
    assert.equal(adapter.getItem("distinct_id"), "anon-123");
    assert.equal(store.getString("posthog:distinct_id"), "anon-123");
  });

  it("shares nothing until someone turns it on, and remembers the choice", () => {
    const store = createMemoryStorage();
    assert.equal(readAnalyticsOptOut(store), true);
    writeAnalyticsOptOut(store, true);
    assert.equal(readAnalyticsOptOut(store), true);
    writeAnalyticsOptOut(store, false);
    assert.equal(readAnalyticsOptOut(store), false);
  });

  it("tracks first-food-log milestone idempotently", () => {
    const store = createMemoryStorage();
    assert.equal(hasRecordedFirstFoodLog(store), false);
    markFirstFoodLogRecorded(store);
    assert.equal(hasRecordedFirstFoodLog(store), true);
    clearFirstFoodLogRecorded(store);
    assert.equal(hasRecordedFirstFoodLog(store), false);
  });
});

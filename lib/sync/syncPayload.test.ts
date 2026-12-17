import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { StorageLike } from "../storage/migrations";
import {
  applySyncPayload,
  buildDeltaSyncPayload,
  buildSyncPayload,
  hasLocalProfileOnboarded,
  recordSyncedSectionHashes,
} from "./syncPayload";

function memoryStore(initial: Record<string, string | number> = {}): StorageLike {
  const map = new Map<string, string | number | boolean>(Object.entries(initial));
  return {
    getString: (k) => {
      const v = map.get(k);
      return typeof v === "string" ? v : undefined;
    },
    getNumber: (k) => {
      const v = map.get(k);
      return typeof v === "number" ? v : undefined;
    },
    set: (k, v) => map.set(k, v),
    delete: (k) => map.delete(k),
  };
}

describe("cloud sync payload builder", () => {
  test("exports local MMKV data and restores it cleanly on a fresh device", () => {
    const source = memoryStore({
      profile: JSON.stringify({ hasCompletedOnboarding: true, targets: { calories: 2100 } }),
      meals: JSON.stringify([{ id: "m1", name: "Dal Chawal" }]),
      meal_items: JSON.stringify([{ id: "i1", mealId: "m1", grams: 200 }]),
      weigh_ins: JSON.stringify([{ date: "2026-12-17", kg: 72.5 }]),
      first_day_of_week_preference: "monday",
    });

    assert.equal(hasLocalProfileOnboarded(source), true);
    const snapshot = buildSyncPayload(source);

    const freshDevice = memoryStore();
    assert.equal(hasLocalProfileOnboarded(freshDevice), false);

    applySyncPayload(freshDevice, { ...snapshot, updatedAt: "2026-12-17T10:00:00Z" });
    assert.equal(hasLocalProfileOnboarded(freshDevice), true);
    assert.equal(freshDevice.getString("first_day_of_week_preference"), "monday");
    assert.equal(JSON.parse(freshDevice.getString("meals") ?? "[]").length, 1);
    assert.equal(JSON.parse(freshDevice.getString("weigh_ins") ?? "[]")[0].kg, 72.5);
  });

  test("delta sync omits unchanged JSONB sections and uploads only modified sections", () => {
    const store = memoryStore({
      profile: JSON.stringify({ hasCompletedOnboarding: true }),
      meals: JSON.stringify([{ id: "m1" }]),
      meal_items: JSON.stringify([]),
      weigh_ins: JSON.stringify([{ at: 1000, kg: 72 }]),
    });

    const first = buildDeltaSyncPayload(store);
    assert.equal(first.hasChanges, true);
    assert.ok(first.payload.profile !== undefined);
    assert.ok(first.payload.mealLogs !== undefined);
    recordSyncedSectionHashes(store, first.payload);

    const idle = buildDeltaSyncPayload(store);
    assert.equal(idle.hasChanges, false);
    assert.equal(idle.payload.profile, undefined);
    assert.equal(idle.payload.mealLogs, undefined);

    store.set("weigh_ins", JSON.stringify([{ at: 1000, kg: 71.5 }]));
    const updated = buildDeltaSyncPayload(store);
    assert.equal(updated.hasChanges, true);
    assert.equal(updated.payload.profile, undefined);
    assert.equal(updated.payload.mealLogs, undefined);
    assert.ok(updated.payload.bodyweightLogs !== undefined);
  });
});

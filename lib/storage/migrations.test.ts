import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  CURRENT_MMKV_SCHEMA_VERSION,
  MMKV_SCHEMA_VERSION_KEY,
  migrateStorage,
  type StorageLike,
} from "./migrations";

function makeMemoryStore(initial: Record<string, string | number> = {}): StorageLike {
  const map = new Map<string, string | number | boolean>(Object.entries(initial));
  return {
    getString(key) {
      const v = map.get(key);
      return typeof v === "string" ? v : undefined;
    },
    getNumber(key) {
      const v = map.get(key);
      return typeof v === "number" ? v : undefined;
    },
    set(key, value) {
      map.set(key, value);
    },
    delete(key) {
      map.delete(key);
    },
  };
}

describe("MMKV schema migrations", () => {
  test("migrates v0 vrat meal plan keys to fasting keys and stamps version", () => {
    const store = makeMemoryStore({
      active_meal_plan: JSON.stringify({
        vratDay: { meals: [] },
        vratDates: ["2026-10-12"],
        days: [],
      }),
    });

    const version = migrateStorage(store);
    assert.equal(version, CURRENT_MMKV_SCHEMA_VERSION);
    assert.equal(store.getNumber(MMKV_SCHEMA_VERSION_KEY), CURRENT_MMKV_SCHEMA_VERSION);

    const migrated = JSON.parse(store.getString("active_meal_plan") ?? "{}") as Record<string, unknown>;
    assert.deepEqual(migrated.fastingDay, { meals: [] });
    assert.deepEqual(migrated.fastingDates, ["2026-10-12"]);
    assert.equal("vratDay" in migrated, false);
    assert.equal("vratDates" in migrated, false);
  });

  test("is idempotent when already at current schema version", () => {
    const store = makeMemoryStore({
      [MMKV_SCHEMA_VERSION_KEY]: CURRENT_MMKV_SCHEMA_VERSION,
      active_meal_plan: JSON.stringify({ fastingDates: ["2026-10-12"] }),
    });
    assert.equal(migrateStorage(store), CURRENT_MMKV_SCHEMA_VERSION);
  });
});

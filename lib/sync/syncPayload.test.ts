import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { StorageLike } from "../storage/types";
import {
  applySyncPayload,
  buildDeltaSyncPayload,
  buildSyncPayload,
  clearSyncedUserData,
  hasLocalProfileOnboarded,
  readSyncOwnerUserId,
  recordSyncedSectionHashes,
  resolveSignInSyncAction,
  writeSyncOwnerUserId,
} from "./syncPayload";

function memoryStore(initial: Record<string, string | number> = {}): StorageLike & { getAllKeys: () => string[] } {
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
    getAllKeys: () => [...map.keys()],
  };
}

describe("cloud sync payload builder", () => {
  test("exports local MMKV data and restores it cleanly on a fresh device", () => {
    const source = memoryStore({
      profile: JSON.stringify({ hasCompletedOnboarding: true, targets: { calories: 2100 } }),
      meals: JSON.stringify([{ id: "m1", name: "Dal Chawal" }]),
      meal_items: JSON.stringify([{ id: "i1", mealId: "m1", grams: 200 }]),
      workout_history: JSON.stringify([{ id: "w1", title: "Push Day" }]),
      workout_routines: JSON.stringify([{ id: "r1", title: "Upper A" }]),
      weigh_ins: JSON.stringify([{ date: "2026-12-17", kg: 72.5 }]),
      cycle_log: JSON.stringify({ enabled: true, periods: [{ start: 1000 }] }),
      food_memory: JSON.stringify({ renames: {}, portions: { oats: { grams: 80, at: 1 } }, units: {} }),
      "hydration_log_2026-12": JSON.stringify({ "2026-12-17": { totalMl: 1250 } }),
      "plan_log_2026-12": JSON.stringify({ "2026-12-17": { m1: { status: "eaten", at: 1 } } }),
      "daily_inputs_2026-12": JSON.stringify({ "2026-12-17": { day: "2026-12-17", steps: 8500, sleepHours: 7.5, updatedAt: 1 } }),
      skin_routine_logs_v1: JSON.stringify({ "2026-12-17": { am: ["cleanser"], pm: ["moisturiser"] } }),
      skin_owned_products_v1: JSON.stringify([{ id: "p1", stepKind: "treatment", label: "Retinol 0.3%", activeKey: "retinoid", startedAt: "2026-12-10T00:00:00Z" }]),
      skin_reactions_v1: JSON.stringify([{ id: "rx1", dateKey: "2026-12-17", kind: "stinging", pausedActive: "retinoid", createdAt: "2026-12-17T08:00:00Z" }]),
      skin_paused_actives_v1: JSON.stringify(["retinoid"]),
      skin_profile_extras_v1: JSON.stringify({ climate: "humid", toneBand: "medium", budgetTier: "mid", fragranceFree: true }),
      health_markers: JSON.stringify([{ id: "h1", key: "hba1c", value: 5.5, unit: "%", at: 1 }]),
      first_day_of_week_preference: "monday",
    });

    assert.equal(hasLocalProfileOnboarded(source), true);
    const snapshot = buildSyncPayload(source);
    assert.equal((snapshot.settings as Record<string, unknown> | undefined)?.cycleLog, undefined);

    const freshDevice = memoryStore();
    assert.equal(hasLocalProfileOnboarded(freshDevice), false);

    applySyncPayload(freshDevice, { ...snapshot, updatedAt: "2026-12-17T10:00:00Z" });
    assert.equal(hasLocalProfileOnboarded(freshDevice), true);
    assert.equal(freshDevice.getString("first_day_of_week_preference"), "monday");
    assert.equal(JSON.parse(freshDevice.getString("meals") ?? "[]").length, 1);
    assert.equal(JSON.parse(freshDevice.getString("workout_history") ?? "[]")[0].id, "w1");
    assert.equal(JSON.parse(freshDevice.getString("workout_routines") ?? "[]")[0].id, "r1");
    assert.equal(JSON.parse(freshDevice.getString("weigh_ins") ?? "[]")[0].kg, 72.5);
    assert.equal(freshDevice.getString("cycle_log"), undefined);
    assert.equal(JSON.parse(freshDevice.getString("food_memory") ?? "{}").portions.oats.grams, 80);
    assert.equal(JSON.parse(freshDevice.getString("hydration_log_2026-12") ?? "{}")["2026-12-17"].totalMl, 1250);
    assert.equal(JSON.parse(freshDevice.getString("plan_log_2026-12") ?? "{}")["2026-12-17"].m1.status, "eaten");
    assert.equal(JSON.parse(freshDevice.getString("daily_inputs_2026-12") ?? "{}")["2026-12-17"].steps, 8500);
    assert.deepEqual(
      JSON.parse(freshDevice.getString("skin_routine_logs_v1") ?? "{}")["2026-12-17"],
      { am: ["cleanser"], pm: ["moisturiser"] },
    );
    assert.equal(JSON.parse(freshDevice.getString("skin_owned_products_v1") ?? "[]")[0].activeKey, "retinoid");
    assert.equal(JSON.parse(freshDevice.getString("skin_reactions_v1") ?? "[]")[0].kind, "stinging");
    assert.deepEqual(JSON.parse(freshDevice.getString("skin_paused_actives_v1") ?? "[]"), ["retinoid"]);
    assert.deepEqual(
      JSON.parse(freshDevice.getString("skin_profile_extras_v1") ?? "{}"),
      { climate: "humid", toneBand: "medium", budgetTier: "mid", fragranceFree: true },
    );
    assert.equal(JSON.parse(freshDevice.getString("health_markers") ?? "[]")[0].key, "hba1c");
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

  test("isolates multi-account sign-in so a new user never overwrites their cloud backup with a previous user's local data", () => {
    assert.equal(
      resolveSignInSyncAction({
        localOnboarded: false,
        ownerUserId: undefined,
        signingInUserId: "u_a",
        hasRemoteBackup: true,
      }),
      "restore",
    );
    assert.equal(
      resolveSignInSyncAction({
        localOnboarded: true,
        ownerUserId: "u_a",
        signingInUserId: "u_a",
        hasRemoteBackup: true,
      }),
      "backup",
    );
    assert.equal(
      resolveSignInSyncAction({
        localOnboarded: true,
        ownerUserId: "u_a",
        signingInUserId: "u_b",
        hasRemoteBackup: true,
      }),
      "switch_and_restore",
    );
    assert.equal(
      resolveSignInSyncAction({
        localOnboarded: true,
        ownerUserId: "u_a",
        signingInUserId: "u_b",
        hasRemoteBackup: false,
      }),
      "skip_foreign_local",
    );

    const store = memoryStore({
      profile: JSON.stringify({ hasCompletedOnboarding: true }),
      meals: JSON.stringify([{ id: "m_a" }]),
      "coach.thread": JSON.stringify([{ role: "user", text: "User A question" }]),
      recipes: JSON.stringify([{ id: "r_a" }]),
      cycle_log: JSON.stringify({ enabled: true, periods: [] }),
      workout_active_session: JSON.stringify({ id: "active_a" }),
      "api_cache:text": JSON.stringify({ k: { value: 1, at: 1 } }),
      "api_cache:last_checkin_recalibrate": JSON.stringify({ calibrationLeft: 1 }),
      "plan_log_2026-12": JSON.stringify({ "2026-12-17": { slot1: { status: "eaten" } } }),
      "hydration_log_2026-12": JSON.stringify({ "2026-12-17": { totalMl: 500 } }),
      "daily_inputs_2026-12": JSON.stringify({ "2026-12-17": { day: "2026-12-17", steps: 9000, updatedAt: 1 } }),
      skin_routine_logs_v1: JSON.stringify({ "2026-12-17": { am: ["cleanser"], pm: [] } }),
      skin_local_timeline_v1: JSON.stringify([{ checkInId: "c1", localUri: "file:///a.jpg", zone: "full_face", createdAt: "2026-12-17T10:00:00Z" }]),
      health_markers: JSON.stringify([{ id: "h1", key: "ldl", value: 90, unit: "mg/dL", at: 1 }]),
      day_targets: JSON.stringify({ adjustments: [{ kcal: 100 }] }),
      skipped_days: JSON.stringify([1000]),
      moments_seen: JSON.stringify({ goalReachedAt: 1000 }),
      milestones_shown: JSON.stringify([25]),
      meal_prep_ticks: JSON.stringify({ step1: true }),
      mmkv_schema_version: 1,
    });
    writeSyncOwnerUserId(store, "u_a");
    assert.equal(readSyncOwnerUserId(store), "u_a");
    clearSyncedUserData(store);
    assert.equal(hasLocalProfileOnboarded(store), false);
    assert.equal(store.getString("meals"), undefined);
    assert.equal(store.getString("coach.thread"), undefined);
    assert.equal(store.getString("recipes"), undefined);
    assert.equal(store.getString("cycle_log"), undefined);
    assert.equal(store.getString("workout_active_session"), undefined);
    assert.equal(store.getString("api_cache:text"), undefined);
    assert.equal(store.getString("api_cache:last_checkin_recalibrate"), undefined);
    assert.equal(store.getString("plan_log_2026-12"), undefined);
    assert.equal(store.getString("hydration_log_2026-12"), undefined);
    assert.equal(store.getString("daily_inputs_2026-12"), undefined);
    assert.equal(store.getString("skin_routine_logs_v1"), undefined);
    assert.equal(store.getString("skin_local_timeline_v1"), undefined);
    assert.equal(store.getString("health_markers"), undefined);
    assert.equal(store.getString("day_targets"), undefined);
    assert.equal(store.getString("skipped_days"), undefined);
    assert.equal(store.getString("moments_seen"), undefined);
    assert.equal(store.getString("milestones_shown"), undefined);
    assert.equal(store.getString("meal_prep_ticks"), undefined);
    assert.equal(store.getNumber("mmkv_schema_version"), 1);
  });
});

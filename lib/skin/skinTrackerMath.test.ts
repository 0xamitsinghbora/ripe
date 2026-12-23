import assert from "node:assert/strict";
import { test } from "node:test";
import {
  computeSkinStreak,
  countConsistentDays,
  pruneRoutineLogs,
  skinDayKey,
  toggleStepInLogs,
  type SkinRoutineLogs,
} from "./skinTrackerMath";

void test("skinDayKey formats local calendar date as YYYY-MM-DD", () => {
  const d = new Date(2026, 11, 23, 23, 55, 0);
  assert.equal(skinDayKey(d), "2026-12-23");
});

void test("toggleStepInLogs toggles steps cleanly without duplicates", () => {
  const first = toggleStepInLogs({}, "2026-12-23", "am", "cleanser");
  assert.equal(first.completed, true);
  assert.equal(first.completedCount, 1);
  assert.deepEqual(first.nextLogs["2026-12-23"]?.am, ["cleanser"]);

  const second = toggleStepInLogs(first.nextLogs, "2026-12-23", "am", "sunscreen");
  assert.equal(second.completedCount, 2);

  const undone = toggleStepInLogs(second.nextLogs, "2026-12-23", "am", "cleanser");
  assert.equal(undone.completed, false);
  assert.deepEqual(undone.nextLogs["2026-12-23"]?.am, ["sunscreen"]);
});

void test("pruneRoutineLogs caps history to 90 days and drops empty days", () => {
  const big: SkinRoutineLogs = {};
  for (let i = 0; i < 110; i++) {
    const d = new Date(2026, 11, 23 - i, 12, 0, 0);
    big[skinDayKey(d)] = { am: ["cleanser"], pm: [] };
  }
  big["2026-12-24"] = { am: [], pm: [] };
  const pruned = pruneRoutineLogs(big);
  assert.equal(Object.keys(pruned).length, 90);
  assert.equal(pruned["2026-12-24"], undefined);
});

void test("computeSkinStreak counts consecutive days ending today or yesterday", () => {
  const now = new Date(2026, 11, 23, 12, 0, 0).getTime();
  const logs: SkinRoutineLogs = {
    "2026-12-22": { am: ["cleanser"], pm: [] },
    "2026-12-21": { am: [], pm: ["moisturiser"] },
    "2026-12-20": { am: ["sunscreen"], pm: [] },
  };
  assert.equal(computeSkinStreak(logs, now), 3);
  assert.equal(countConsistentDays(logs, 7, now), 3);

  const withToday: SkinRoutineLogs = { ...logs, "2026-12-23": { am: ["cleanser"], pm: [] } };
  assert.equal(computeSkinStreak(withToday, now), 4);
});

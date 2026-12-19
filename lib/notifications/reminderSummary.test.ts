import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULT_SETTINGS } from "./planner";
import { pausedKinds, remindersValue } from "./reminderSummary";

void test("counts the reminders that are on", () => {
  assert.equal(remindersValue({ ...DEFAULT_SETTINGS, enabled: true }), "6 on");
  assert.equal(remindersValue({ ...DEFAULT_SETTINGS, enabled: true, waterReminders: false, nudges: false }), "4 on");
  assert.equal(remindersValue({ ...DEFAULT_SETTINGS, enabled: false }), "Off");
});

void test("names the kinds that stopped themselves", () => {
  assert.deepEqual(pausedKinds({}), []);
  assert.deepEqual(pausedKinds({ hydration: 5, meal: 3 }), [
    { kind: "meal", name: "Meals" },
    { kind: "hydration", name: "Water" },
  ]);
});

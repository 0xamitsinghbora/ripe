import assert from "node:assert/strict";
import { test } from "node:test";
import type { DietPlan } from "@/shared/plans";
import { readCheckedState as readChecked, shoppingWeekKey } from "./shoppingCheckedLogic";

const plan: DietPlan = { id: "plan-1", createdAt: 1, days: [] };

void test("shopping list ticks reset cleanly across weeks on the same plan", () => {
  const week1Wed = new Date(2026, 11, 9, 10, 0);
  const week1Sun = new Date(2026, 11, 13, 21, 0);
  const week2Mon = new Date(2026, 11, 14, 8, 0);

  const w1Key = shoppingWeekKey(week1Wed);
  assert.equal(w1Key, "2026-12-07");
  assert.equal(shoppingWeekKey(week1Sun), w1Key);
  assert.equal(shoppingWeekKey(week2Mon), "2026-12-14");

  const stored = JSON.stringify({ planId: "plan-1", weekKey: w1Key, keys: ["rice", "toor dal"] });
  assert.deepEqual([...readChecked(stored, plan, week1Sun)], ["rice", "toor dal"]);
  assert.deepEqual([...readChecked(stored, plan, week2Mon)], []);

  // Legacy entries without weekKey also reset instead of staying permanently ticked.
  const legacy = JSON.stringify({ planId: "plan-1", keys: ["rice"] });
  assert.deepEqual([...readChecked(legacy, plan, week1Wed)], []);
});

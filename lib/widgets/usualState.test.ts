import assert from "node:assert/strict";
import { test } from "node:test";
import type { Meal } from "@/shared/domain";
import { usualState } from "./usualState";

const NOW = new Date(2026, 11, 20, 13).getTime();
const lunch = (daysAgo: number): Meal => ({
  id: `m${daysAgo}`,
  name: "Dal and rice",
  status: "done",
  mealType: "lunch",
  createdAt: NOW - daysAgo * 86_400_000,
  updatedAt: NOW,
  totalMacros: { calories: 445, protein: 18, carbs: 70, fat: 9 },
});

test("usualState: offers the usual lunch at lunch time", () => {
  const state = usualState([lunch(1), lunch(2), lunch(3)], NOW);
  assert.deepEqual([state.slot, state.usual?.mealId, state.logged], ["lunch", "m1", null]);
});

test("usualState: once lunch is logged, says so", () => {
  const state = usualState([lunch(0), lunch(1), lunch(2)], NOW);
  assert.deepEqual(state.logged, { name: "Dal and rice", calories: 445 });
});

test("usualState: nothing logged yet", () => {
  assert.deepEqual(usualState([], NOW), { slot: "lunch", usual: null, logged: null });
});

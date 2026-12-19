import assert from "node:assert/strict";
import { test } from "node:test";
import type { Profile } from "@/shared/domain";
import { goalChanges } from "./goalChanges";

const now = new Date(2026, 11, 18).getTime();
const plan = (kcal: number, protein: number, goalKg: number | null, weeks = 18): Profile =>
  ({
    targets: { calories: kcal, protein, carbs: 200, fat: 60 },
    hasCompletedOnboarding: true,
    data: {
      measurementSystem: "metric",
      weight: 77,
      targetWeight: goalKg ?? 77,
      goal: goalKg === null ? "maintain" : "lose",
      phaseStartedAt: now,
      phases: goalKg === null ? [] : [{ plan: "cut", goal: "lose", targetWeight: goalKg, weeklyRateKg: 0.5, weeks }],
    },
  }) as unknown as Profile;

void test("a faster pace: the same goal, sooner", () => {
  assert.deepEqual(goalChanges(plan(2100, 110, 68), plan(1850, 120, 68, 13), now), [
    { label: "Daily calories", from: "2,100", to: "1,850" },
    { label: "Protein", from: "110 g", to: "120 g" },
    { label: "Reach 68 kg", from: "April 2027", to: "March 2027" },
  ]);
});

void test("a new goal weight gets its own row, and what stays has no old value", () => {
  assert.deepEqual(goalChanges(plan(2100, 110, 68), plan(2100, 115, 72), now), [
    { label: "Daily calories", to: "2,100" },
    { label: "Protein", from: "110 g", to: "115 g" },
    { label: "Goal weight", from: "68 kg", to: "72 kg" },
    { label: "Reach 72 kg", to: "April 2027" },
  ]);
});

void test("keeping weight has no date", () => {
  assert.deepEqual(goalChanges(plan(2100, 110, 68), plan(2600, 110, null), now).at(-1), {
    label: "Your weight",
    to: "Stays about the same",
  });
});

import assert from "node:assert/strict";
import { test } from "node:test";
import type { ProfileData } from "@/shared/domain";
import { calorieRange, weeklyChangeKg } from "./calorieRange";

const now = Date.parse("2026-12-19T12:00:00Z");
const person: ProfileData = {
  sex: "male",
  birthDate: Date.parse("1994-05-01"),
  height: 1.75,
  weight: 78,
  activityLevel: "moderately_active",
  goal: "lose",
  weightChangeRate: 0.5,
  targetWeight: 70,
  measurementSystem: "metric",
};

void test("the range runs from the safe floor to a small surplus", () => {
  const range = calorieRange(person, now);
  assert.ok(range.min >= 1600);
  assert.ok(range.min >= range.maintenance * 0.7 - 10);
  assert.ok(range.max <= range.maintenance * 1.2 + 10);
});

void test("the floor holds for a small body", () => {
  const range = calorieRange({ ...person, sex: "female", height: 1.5, weight: 45, activityLevel: "sedentary" }, now);
  assert.ok(range.min >= 1200);
});

void test("nobody under 18 goes below what they use", () => {
  const range = calorieRange({ ...person, birthDate: Date.parse("2011-05-01") }, now);
  assert.ok(range.min >= range.maintenance - 10);
});

void test("pregnant or breastfeeding, nobody goes below what they use", () => {
  const woman = { ...person, sex: "female" as const };
  for (const maternity of ["pregnant", "breastfeeding"] as const) {
    const range = calorieRange({ ...woman, maternity }, now);
    assert.ok(range.min >= range.maintenance - 10);
  }
  // Left over from before the sex was changed: it doesn't apply.
  assert.ok(calorieRange({ ...person, maternity: "pregnant" }, now).min < calorieRange(person, now).maintenance - 100);
});

void test("calories to weekly change", () => {
  assert.equal(Math.round(weeklyChangeKg(2050, 2600) * 10) / 10, -0.5);
  assert.equal(weeklyChangeKg(2600, 2600), 0);
});

import assert from "node:assert/strict";
import { test } from "node:test";
import { getStreak, isMilestone } from "./streaks";
import { getWeeklyReport, weekStart } from "./weeklyReport";

// Thursday 2026-07-02, 20:00 local.
const now = new Date(2026, 6, 2, 20).getTime();
const at = (daysAgo: number, hour = 12) => {
  const d = new Date(now);
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, 0, 0, 0);
  return d.getTime();
};
const meal = (daysAgo: number, status: "done" | "deleted" | "error" = "done", kcal = 2000, protein = 150) => ({
  status,
  createdAt: at(daysAgo),
  totalMacros: { calories: kcal, protein, fat: 0, carbs: 0 },
});

void test("streak counts consecutive days ending today", () => {
  const s = getStreak([meal(0), meal(1), meal(2), meal(4)], now);
  assert.equal(s.current, 3);
  assert.equal(s.isTodayLogged, true);
  assert.equal(s.isAtRisk, false);
});

void test("streak survives until today ends, flagged at risk", () => {
  const s = getStreak([meal(1), meal(2)], now);
  assert.equal(s.current, 2);
  assert.equal(s.isAtRisk, true);
});

void test("a missed day breaks the streak", () => {
  assert.equal(getStreak([meal(2), meal(3)], now).current, 0);
});

void test("deleted and failed meals don't count", () => {
  assert.equal(getStreak([meal(0, "deleted"), meal(0, "error")], now).current, 0);
});

void test("best streak is the longest run ever", () => {
  const s = getStreak([meal(0), meal(10), meal(11), meal(12), meal(13)], now);
  assert.equal(s.best, 4);
  assert.equal(s.current, 1);
});

void test("several meals on one day count once", () => {
  assert.equal(getStreak([meal(0), { ...meal(0), createdAt: at(0, 8) }], now).current, 1);
});

void test("milestones", () => {
  assert.equal(isMilestone(7), true);
  assert.equal(isMilestone(8), false);
});

void test("week starts on the chosen weekday", () => {
  // Monday 2026-06-29.
  assert.equal(weekStart(now, 1), new Date(2026, 5, 29).getTime());
  // Sunday 2026-06-28.
  assert.equal(weekStart(now, 0), new Date(2026, 5, 28).getTime());
});

void test("weekly report summarises the week", () => {
  const r = getWeeklyReport({
    // Mon..Thu of the current week (Monday start), plus one the week before.
    meals: [meal(3, "done", 2100, 140), meal(2, "done", 1500, 100), meal(0, "done", 2000, 160), meal(5)],
    targets: { calories: 2000, protein: 150 },
    weighIns: [
      { at: at(3), kg: 80.4 },
      { at: at(1), kg: 80 },
      { at: at(0), kg: 79.9 },
    ],
    workoutTimes: [at(3), at(3, 18), at(1)],
    weekOf: now,
    weekStartsOn: 1,
    now,
  });
  assert.equal(r.daysElapsed, 4);
  assert.equal(r.daysLogged, 3);
  assert.equal(r.avgCalories, Math.round((2100 + 1500 + 2000) / 3));
  assert.equal(r.daysOnCalories, 2);
  assert.equal(r.daysOnProtein, 2);
  assert.equal(r.weightChangeKg, -0.5);
  assert.equal(r.workoutDays, 2);
  assert.equal(r.previousDaysLogged, 1);
});

void test("empty week has no averages", () => {
  const r = getWeeklyReport({
    meals: [],
    targets: { calories: 2000, protein: 150 },
    weighIns: [],
    workoutTimes: [],
    weekOf: now,
    weekStartsOn: 1,
    now,
  });
  assert.equal(r.avgCalories, undefined);
  assert.equal(r.weightChangeKg, undefined);
});

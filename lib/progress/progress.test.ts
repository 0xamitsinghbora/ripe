import assert from "node:assert/strict";
import { test } from "node:test";
import { dayOf, getStreak, isMilestone } from "./streaks";
import { getWeeklyReport, weekStart } from "./weeklyReport";
import { mealTypeForTime } from "../meal/mealTime";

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

void test("06:00 AM rollover groups 4 PM to 2:30 AM shift meals into one waking day", () => {
  const ROLLOVER = 6 * 60;
  // Day 1 shift: 2026-07-01 16:00 -> 2026-07-02 02:30.
  const wake1 = new Date(2026, 6, 1, 16, 0, 0, 0);
  const mid1 = new Date(2026, 6, 1, 21, 30, 0, 0);
  const preSleep1 = new Date(2026, 6, 2, 2, 30, 0, 0);
  // Day 2 shift: 2026-07-02 16:30 -> 2026-07-03 02:30, evaluated at 03:30 AM.
  const wake2 = new Date(2026, 6, 2, 16, 30, 0, 0);
  const evalNow = new Date(2026, 6, 3, 3, 30, 0, 0).getTime();

  assert.equal(dayOf(wake1.getTime(), ROLLOVER), dayOf(preSleep1.getTime(), ROLLOVER));
  assert.equal(mealTypeForTime(wake1, ROLLOVER), "breakfast");
  assert.equal(mealTypeForTime(mid1, ROLLOVER), "lunch");
  assert.equal(mealTypeForTime(preSleep1, ROLLOVER), "dinner");

  const meals = [
    { status: "done" as const, createdAt: wake1.getTime(), totalMacros: { calories: 800, protein: 50, fat: 25, carbs: 80 } },
    { status: "done" as const, createdAt: preSleep1.getTime(), totalMacros: { calories: 1400, protein: 90, fat: 40, carbs: 140 } },
    { status: "done" as const, createdAt: wake2.getTime(), totalMacros: { calories: 1000, protein: 70, fat: 30, carbs: 100 } },
  ];

  // With rollover, those span 2 consecutive waking days (Jul 1 & Jul 2), not 3 calendar dates.
  const streak = getStreak(meals, evalNow, ROLLOVER);
  assert.equal(streak.current, 2);
  assert.equal(streak.isTodayLogged, true);

  const report = getWeeklyReport({
    meals,
    targets: { calories: 2200, protein: 140 },
    weighIns: [
      { at: wake1.getTime(), kg: 82 },
      { at: wake2.getTime(), kg: 81.6 },
    ],
    workoutTimes: [],
    weekOf: evalNow,
    weekStartsOn: 1,
    rolloverMinutes: ROLLOVER,
    now: evalNow,
  });
  assert.equal(report.daysLogged, 2);
  assert.equal(report.daysOnCalories, 1);
});

void test("skipped days pause the streak instead of breaking it", () => {
  const skipped = new Set([dayOf(at(2)), dayOf(at(3))]);
  const s = getStreak([meal(0), meal(1), meal(4), meal(5)], now, 0, skipped);
  assert.equal(s.current, 4);
  assert.equal(s.best, 4);
  // Without them, the gap breaks it.
  assert.equal(getStreak([meal(0), meal(1), meal(4), meal(5)], now).current, 2);
});

void test("a streak paused through yesterday still holds today", () => {
  const skipped = new Set([dayOf(at(1)), dayOf(at(2))]);
  const s = getStreak([meal(3), meal(4)], now, 0, skipped);
  assert.equal(s.current, 2);
  assert.equal(s.isAtRisk, true);
});

void test("estimated fill-in meals don't extend a streak", () => {
  const estimated = { ...meal(1), estimated: true as const };
  assert.equal(getStreak([meal(0), estimated, meal(2)], now).current, 1);
});

void test("weekly report leaves skipped days out of the days to log", () => {
  const input = {
    meals: [meal(0)],
    targets: { calories: 2000, protein: 150 },
    weighIns: [],
    workoutTimes: [],
    weekOf: now,
    weekStartsOn: 1,
    now,
  };
  const full = getWeeklyReport(input);
  const skipped = getWeeklyReport({ ...input, skippedDays: new Set([dayOf(at(1)), dayOf(at(2))]) });
  assert.equal(skipped.daysElapsed, full.daysElapsed - 2);
});

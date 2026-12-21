import assert from "node:assert/strict";
import { test } from "node:test";
import { getWeeklyReport } from "./weeklyReport";

const DAY = 86_400_000;

void test("getWeeklyReport excludes estimated coming-back meals from daysLogged and averages", () => {
  const monday = new Date(2026, 11, 7, 0, 0, 0, 0).getTime();
  const report = getWeeklyReport({
    weekOf: monday,
    weekStartsOn: 1,
    now: monday + 6 * DAY + 12 * 3_600_000,
    targets: { calories: 2000, protein: 120 },
    weighIns: [],
    workoutTimes: [],
    skippedDays: new Set([monday + 2 * DAY, monday + 3 * DAY]),
    meals: [
      { status: "done", createdAt: monday + 9 * 3_600_000, totalMacros: { calories: 2000, protein: 120, carbs: 200, fat: 60 } },
      { status: "done", createdAt: monday + DAY + 9 * 3_600_000, totalMacros: { calories: 1800, protein: 110, carbs: 180, fat: 55 } },
      {
        status: "done",
        estimated: true,
        createdAt: monday + 2 * DAY + 9 * 3_600_000,
        totalMacros: { calories: 900, protein: 30, carbs: 100, fat: 30 },
      },
      {
        status: "done",
        estimated: true,
        createdAt: monday + 3 * DAY + 9 * 3_600_000,
        totalMacros: { calories: 900, protein: 30, carbs: 100, fat: 30 },
      },
    ],
  });

  assert.equal(report.daysElapsed, 5);
  assert.equal(report.daysLogged, 2);
  assert.equal(report.avgCalories, 1900);
  assert.equal(report.avgProtein, 115);
});

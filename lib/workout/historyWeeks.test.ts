import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { durationText, historyWeeks, monthTotals } from "./historyWeeks";
import type { WorkoutSession } from "./sessionTypes";

const at = (month: number, day: number, year = 2025) => new Date(year, month - 1, day, 12).getTime();
const session = (startTime: number, minutes = 30): WorkoutSession => ({
  id: String(startTime), title: "A", startTime, durationSeconds: minutes * 60, exercises: [], volumeKg: 0, totalSets: 0, totalReps: 0,
});

describe("historyWeeks", () => {
  const now = at(12, 18);
  it("groups by week, newest first", () => {
    const weeks = historyWeeks([session(at(12, 2)), session(at(12, 16)), session(at(12, 18)), session(at(12, 9))], now, 1);
    assert.deepEqual(weeks.map((w) => [w.label, w.sessions.length]), [["This week", 2], ["Last week", 1], ["1 to 7 Dec", 1]]);
    assert.equal(weeks[0].sessions[0].startTime, at(12, 18));
  });
  it("names both months, and the year when it's another one", () => {
    assert.equal(historyWeeks([session(at(10, 30))], now, 1)[0].label, "27 Oct to 2 Nov");
    assert.equal(historyWeeks([session(at(12, 10, 2024))], now, 1)[0].label, "9 to 15 Dec 2024");
  });
  it("is empty without workouts", () => {
    assert.deepEqual(historyWeeks([], now, 1), []);
  });
});

describe("totals", () => {
  it("counts this month only", () => {
    assert.deepEqual(monthTotals([session(at(12, 2)), session(at(11, 30))], at(12, 18)), { count: 1, seconds: 1800 });
  });
  it("writes time the short way", () => {
    assert.deepEqual([46 * 60, 7200, 30000].map(durationText), ["46 min", "2 h", "8 h 20"]);
  });
});

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { upcomingWeekdays, weekStatus } from "./weekStatus";

// Wed 15 Jan 2025, local noon.
const WED = new Date(2025, 0, 15, 12).getTime();
const DAY = 86_400_000;
const statuses = (...args: Parameters<typeof weekStatus>) => weekStatus(...args).map((d) => d.status);

describe("weekStatus", () => {
  it("shows done, today, planned and rest days", () => {
    assert.deepEqual(statuses([1, 3, 6], [{ startTime: WED - 2 * DAY }], WED, 1), [
      "done", "rest", "today", "rest", "rest", "plan", "rest",
    ]);
  });
  it("turns today into done, and a missed day into rest", () => {
    assert.deepEqual(statuses([1, 3], [{ startTime: WED }], WED, 1).slice(0, 3), ["rest", "rest", "done"]);
  });
  it("rests today when it isn't a picked day", () => {
    const today = weekStatus([1, 5], [], WED, 1)[2];
    assert.deepEqual(today, { weekday: 3, status: "rest", isToday: true });
  });
  it("leaves the other days open without picked days", () => {
    assert.deepEqual(statuses(undefined, [], WED, 1), ["free", "free", "today", "free", "free", "free", "free"]);
  });
  it("starts on the user's first day", () => {
    assert.equal(weekStatus([], [], WED, 0)[0].weekday, 0);
  });
});

describe("upcomingWeekdays", () => {
  it("starts today when today is still to do", () => {
    assert.deepEqual(upcomingWeekdays([1, 3, 5], { done: false }, WED, 3), [3, 5, 1]);
  });
  it("starts tomorrow when done or resting", () => {
    assert.deepEqual(upcomingWeekdays([1, 3, 5], { done: true }, WED, 2), [5, 1]);
    assert.deepEqual(upcomingWeekdays([1, 4], { done: false, rest: true }, WED, 1), [4]);
  });
  it("is empty without days", () => {
    assert.deepEqual(upcomingWeekdays(undefined, { done: false }, WED, 3), []);
  });
});

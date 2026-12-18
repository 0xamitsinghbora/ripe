import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { PLAN_ROUTINE_PREFIX, planToday } from "./planToday";

const day = { name: "A", focus: "x", exercises: [] };
const plan = { days: [day, day, day] };
// Wed 15 Jan 2025, local noon.
const WED = new Date(2025, 0, 15, 12).getTime();
const DAY = 86_400_000;
const session = (index: number, at: number) => ({ routineId: `${PLAN_ROUTINE_PREFIX}${index}`, startTime: at });

describe("planToday", () => {
  it("starts at day 0 and moves on after a session", () => {
    assert.deepEqual(planToday(plan, [], WED), { index: 0, done: false });
    assert.deepEqual(planToday(plan, [session(0, WED - DAY)], WED), { index: 1, done: false });
    assert.deepEqual(planToday(plan, [session(2, WED - DAY)], WED), { index: 0, done: false });
    assert.deepEqual(planToday(plan, [session(1, WED - 1000)], WED), { index: 1, done: true });
  });

  it("is a rest day on weekdays that weren't picked", () => {
    const picked = { ...plan, weekdays: [1, 3, 5] };
    assert.deepEqual(planToday(picked, [], WED), { index: 0, done: false });
    assert.deepEqual(planToday(picked, [session(0, WED - DAY * 2)], WED + DAY), { index: 1, done: false, rest: true });
  });

  it("shows a session done on a rest day as done", () => {
    const picked = { ...plan, weekdays: [1] };
    assert.deepEqual(planToday(picked, [session(0, WED - 1000)], WED), { index: 0, done: true });
  });

  it("handles an empty plan", () => {
    assert.deepEqual(planToday(null, [], WED), { index: 0, done: false });
  });
});

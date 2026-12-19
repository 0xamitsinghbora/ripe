import assert from "node:assert/strict";
import { test } from "node:test";
import { festivalWeekDays } from "./festivalDays";

test("festivalWeekDays: four days before, the festival, and the days after", () => {
  const days = festivalWeekDays([new Date(2027, 9, 29).getTime(), new Date(2027, 9, 30).getTime()]);
  assert.equal(days.length, 7);
  assert.equal(days[0], new Date(2027, 9, 25).getTime());
  assert.equal(days[4], new Date(2027, 9, 29).getTime());
});

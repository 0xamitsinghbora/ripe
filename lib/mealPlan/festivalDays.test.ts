import assert from "node:assert/strict";
import { test } from "node:test";
import { festivalBanking } from "@/shared/nutrition/festivals";
import { festivalOnDay, festivalWeekDays } from "./festivalDays";

test("festivalWeekDays: four days before, the festival, and the days after", () => {
  const days = festivalWeekDays([new Date(2027, 9, 29).getTime(), new Date(2027, 9, 30).getTime()]);
  assert.equal(days.length, 7);
  assert.equal(days[0], new Date(2027, 9, 25).getTime());
  assert.equal(days[4], new Date(2027, 9, 29).getTime());
});

test("festivalOnDay: only on the festival's own days, not while saving for it", () => {
  const dec = (day: number) => new Date(2026, 11, day).getTime();
  const id = `christmas:${dec(25)}`;
  const saved = festivalBanking({ id, base: 2100, floor: 1600, today: dec(20), festivalDays: [dec(25)] });
  assert.equal(festivalOnDay(saved, dec(20)), null);
  assert.equal(festivalOnDay(saved, dec(24)), null);
  assert.equal(festivalOnDay(saved, dec(26)), null);
  assert.equal(festivalOnDay([], dec(25)), null);
  const christmas = festivalOnDay(saved, dec(25));
  assert.equal(christmas?.festival, "christmas");
  assert.deepEqual(christmas.days, [dec(25)]);
  assert.equal(christmas.adjustments.length, saved.length);
});

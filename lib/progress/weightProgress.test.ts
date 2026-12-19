import assert from "node:assert/strict";
import { test } from "node:test";
import type { ProfileData } from "@/shared/domain";
import { DAY_MS, WEEK_MS } from "@/shared/math";
import { goalShare, weeksToGo, weightDays } from "./weightProgress";

const now = new Date(2026, 11, 18, 9).getTime();

test("weightDays: nothing without a weigh-in", () => {
  assert.deepEqual(weightDays([], now), []);
});

test("weightDays: at least two weeks, at most half a year, ending now", () => {
  const short = weightDays([{ at: now - DAY_MS, kg: 80 }], now);
  assert.equal(short.length, 14);
  assert.equal(short.at(-1)?.at, now);
  assert.equal(short[0].trend, null);
  assert.equal(short.at(-1)?.trend, 80);
  assert.equal(weightDays([{ at: now - 400 * DAY_MS, kg: 80 }], now).length, 180);
});

test("weightDays: the day's last weigh-in is the dot, the week's average the line", () => {
  const days = weightDays(
    [
      { at: now - 2 * DAY_MS, kg: 80 },
      { at: now - 3_600_000, kg: 78.4 },
      { at: now - 60_000, kg: 78 },
    ],
    now,
  );
  assert.equal(days.at(-1)?.raw, 78);
  assert.equal(days.at(-2)?.raw, null);
  assert.equal(days.at(-1)?.trend, 78.8);
});

test("goalShare: works both ways and stays between 0 and 1", () => {
  assert.equal(goalShare(80, 77, 68), 0.25);
  assert.equal(goalShare(60, 63, 66), 0.5);
  assert.equal(goalShare(80, 82, 68), 0);
  assert.equal(goalShare(80, 60, 68), 1);
  assert.equal(goalShare(70, 70, 70), 0);
});

test("weeksToGo: what is left of every phase", () => {
  const phase: NonNullable<ProfileData["phases"]>[number] = { plan: "lose", goal: "lose", targetWeight: 70, weeklyRateKg: 0.5 };
  const phases = [{ ...phase, weeks: 10 }, { ...phase, weeks: 6 }];
  assert.equal(weeksToGo({ phases, phaseStartedAt: now - 3 * WEEK_MS }, now), 13);
  assert.equal(weeksToGo({ phases, phaseStartedAt: now - 30 * WEEK_MS }, now), 0);
  assert.equal(weeksToGo({ phases: [phase], phaseStartedAt: now }, now), undefined);
  assert.equal(weeksToGo({ phases }, now), undefined);
});

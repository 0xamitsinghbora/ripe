import assert from "node:assert/strict";
import { test } from "node:test";
import { weeklyHeadline } from "./weeklyHeadline";

const kg = (value: number) => `${value.toFixed(1)} kg`;

test("weeklyHeadline: steady, down, up", () => {
  assert.equal(weeklyHeadline({ daysLogged: 6, weightChangeKg: 0.1 }, kg), "A steady week");
  assert.equal(weeklyHeadline({ daysLogged: 6 }, kg), "A steady week");
  assert.equal(weeklyHeadline({ daysLogged: 6, weightChangeKg: -0.4 }, kg), "A steady week, down 0.4 kg");
  assert.equal(weeklyHeadline({ daysLogged: 6, weightChangeKg: 0.5 }, kg), "Up 0.5 kg this week");
});

test("weeklyHeadline: too little logged, whatever the scale says", () => {
  assert.equal(weeklyHeadline({ daysLogged: 2, weightChangeKg: -1 }, kg), "Not enough logs to sum up yet");
  assert.equal(weeklyHeadline({ daysLogged: 0 }, kg), "Not enough logs to sum up yet");
});

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { clampSleepHours, clampSteps, mergeDailyInput, monthKeysBetween } from "./dailyInputsMerge";

describe("dailyInputsMerge", () => {
  it("lets manual overrides permanently beat Health Connect sync per field", () => {
    const synced = mergeDailyInput(undefined, "2026-12-20", { steps: 6500, sleepHours: 6.5 }, "health_connect", 1000);
    assert.equal(synced.steps, 6500);
    assert.equal(synced.stepsSource, "health_connect");
    assert.equal(synced.sleepHours, 6.5);
    assert.equal(synced.sleepSource, "health_connect");

    const manual = mergeDailyInput(synced, "2026-12-20", { sleepHours: 8.0 }, "manual", 2000);
    assert.equal(manual.sleepHours, 8.0);
    assert.equal(manual.sleepSource, "manual");
    assert.equal(manual.stepsSource, "health_connect");

    // Next Health Connect sync updates steps, but MUST NOT overwrite manual sleep.
    const resynced = mergeDailyInput(manual, "2026-12-20", { steps: 9200, sleepHours: 5.0 }, "health_connect", 3000);
    assert.equal(resynced.steps, 9200);
    assert.equal(resynced.stepsSource, "health_connect");
    assert.equal(resynced.sleepHours, 8.0);
    assert.equal(resynced.sleepSource, "manual");
  });

  it("clamps steps and sleep hours safely", () => {
    assert.equal(clampSteps(-500), 0);
    assert.equal(clampSteps(250_000), 150_000);
    assert.equal(clampSleepHours(-1), 0);
    assert.equal(clampSleepHours(30), 24);
    assert.equal(clampSleepHours(7.36), 7.4);
  });

  it("lists inclusive YYYY-MM buckets across year boundary", () => {
    const start = new Date(2025, 10, 15).getTime(); // Nov 2025
    const end = new Date(2026, 1, 2).getTime(); // Feb 2026
    assert.deepEqual(monthKeysBetween(start, end), ["2025-11", "2025-12", "2026-01", "2026-02"]);
  });
});

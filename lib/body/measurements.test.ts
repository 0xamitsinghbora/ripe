import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { tapeChange, waistSiteStats } from "./measurements";

describe("measurements (upper & lower waist)", () => {
  it("ignores legacy entries lacking optional waist sites", () => {
    const entries = [
      { at: 1000, neck: 38, waist: 88, hip: 98 },
      { at: 2000, neck: 38, waist: 86, hip: 97, upperWaist: 84, lowerWaist: 90 },
      { at: 3000, neck: 38, waist: 84, hip: 96, upperWaist: 81.5, lowerWaist: 87 },
    ];
    assert.equal(tapeChange(entries, "waist", "metric"), -4);
    assert.equal(tapeChange(entries, "upperWaist", "metric"), -2);
    assert.equal(tapeChange(entries, "lowerWaist", "metric"), -3);
    assert.deepEqual(waistSiteStats(entries, "upperWaist", "metric"), {
      start: 84,
      now: 81.5,
      change: -2,
    });
  });

  it("returns empty stats when no upper/lower readings exist", () => {
    const entries = [{ at: 1000, neck: 38, waist: 88, hip: 98 }];
    assert.deepEqual(waistSiteStats(entries, "upperWaist", "metric"), {});
    assert.equal(tapeChange(entries, "lowerWaist", "imperial"), undefined);
  });
});

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { barWeekMax, barWeekSummary, type BarDay } from "./barWeek";

const day = (name: string, value: number | null): BarDay => ({ name, letter: name.charAt(0), value });

describe("barWeekSummary", () => {
  const days = [day("Tuesday", 1650), day("Wednesday", 2310), day("Thursday", null)];

  it("says the highlighted day, its gap to target and the average of logged days", () => {
    assert.equal(
      barWeekSummary("Calories this week", days, 1, 2100),
      "Calories this week. Wednesday 2,310, 210 over target. Week average 1,980.",
    );
  });

  it("says under and on target", () => {
    assert.match(barWeekSummary("Calories", days, 0, 2100), /Tuesday 1,650, 450 under target\./);
    assert.match(barWeekSummary("Calories", days, 1, 2310), /Wednesday 2,310, on target\./);
  });

  it("works with no target, no highlight and an empty highlighted day", () => {
    assert.match(barWeekSummary("Calories", days, 1), /Wednesday 2,310\. Week/);
    assert.equal(barWeekSummary("Calories", days), "Calories. Week average 1,980.");
    assert.match(barWeekSummary("Calories", days, 2, 2100), /Thursday, nothing logged\./);
  });

  it("says when the whole week is empty", () => {
    assert.equal(barWeekSummary("Calories", [day("Monday", null)], 0, 2100), "Calories. Nothing logged yet.");
  });
});

describe("barWeekMax", () => {
  it("covers the biggest day and the target, and is never zero", () => {
    assert.equal(barWeekMax([day("Monday", 900)], 2100), 2100);
    assert.equal(barWeekMax([day("Monday", 2500)], 2100), 2500);
    assert.equal(barWeekMax([day("Monday", null)]), 1);
  });
});

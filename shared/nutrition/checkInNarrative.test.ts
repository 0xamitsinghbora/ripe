import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { WeeklyCheckInSummary } from "../domain";
import { checkInFacts, formatCheckInFallbackNarrative } from "./checkInNarrative";

const summary: WeeklyCheckInSummary = {
  status: "calibrated",
  previous_tdee: 2450,
  new_tdee: 2340,
  delta_tdee: -110,
  trend_weight_kg: 76.4,
  weekly_rate_kg: -0.32,
  goal_rate_kg: -0.5,
  new_daily_targets: { kcal: 1790, protein_g: 155, carbs_g: 165, fat_g: 56 },
};

describe("check-in narrative", () => {
  it("gives weights in the unit the person uses", () => {
    assert.match(formatCheckInFallbackNarrative(summary), /is 76\.4 kg \(-0\.32 kg\/wk vs -0\.5 kg\/wk goal\)/);
    const lbs = formatCheckInFallbackNarrative(summary, "lbs");
    assert.match(lbs, /is 168\.4 lbs \(-0\.71 lbs\/wk vs -1\.1 lbs\/wk goal\)/);
    assert.doesNotMatch(lbs, /kg/);
  });
  it("never hands the model kilograms for someone on pounds", () => {
    assert.equal(checkInFacts(summary, "kg"), summary);
    const facts = JSON.stringify(checkInFacts(summary, "lbs"));
    assert.match(facts, /"trend_weight_lbs":168\.4/);
    assert.doesNotMatch(facts, /kg/);
  });
  it("leaves out a trend that isn't known yet", () => {
    const { trend_weight_kg: _t, weekly_rate_kg: _r, ...rest } = summary;
    const held: WeeklyCheckInSummary = { ...rest, status: "insufficient_data", reason: "low_weigh_ins", delta_tdee: 0 };
    assert.equal("trend_weight_lbs" in checkInFacts(held, "lbs"), false);
  });
});

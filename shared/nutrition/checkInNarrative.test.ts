import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { WeeklyCheckInSummary } from "../domain";
import { checkInFacts, formatCheckInFallbackNarrative, heldCheckInTitle } from "./checkInNarrative";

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
    assert.equal(
      formatCheckInFallbackNarrative(summary),
      "You weigh about 76.4 kg, going down 0.32 kg a week. Your plan is going down 0.5 kg a week. Your body uses about 2340 kcal a day, 110 less than we thought, so your target is 1790 kcal and 155 g protein a day.",
    );
    const lbs = formatCheckInFallbackNarrative(summary, "lbs");
    assert.match(lbs, /168\.4 lbs, going down 0\.71 lbs a week\. Your plan is going down 1\.1 lbs a week/);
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
  it("says so when nothing moved", () => {
    const steady = formatCheckInFallbackNarrative({ ...summary, delta_tdee: 0, weekly_rate_kg: 0, goal_rate_kg: 0 });
    assert.match(steady, /holding steady\. Your plan is holding steady\. Your body still uses/);
  });
  it("never says the plan was updated when the target was held", () => {
    const { trend_weight_kg: _t, weekly_rate_kg: _r, ...rest } = summary;
    for (const reason of ["low_weigh_ins", "no_recent_weight", "low_log_coverage", "cold_start"] as const) {
      const held: WeeklyCheckInSummary = { ...rest, status: "insufficient_data", reason, delta_tdee: 0 };
      assert.doesNotMatch(heldCheckInTitle(held), /updated/);
      assert.match(formatCheckInFallbackNarrative(held), /stays at 1790 kcal and 155 g/);
    }
  });
});

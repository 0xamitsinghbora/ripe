import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  formatHealthMarkerDelta,
  formatHealthMarkerValue,
  summarizeHealthMarkers,
  validateHealthMarkerValue,
} from "./healthMarkers";

describe("healthMarkers", () => {
  it("validates physiological bounds and rounds decimals", () => {
    assert.deepEqual(validateHealthMarkerValue("hba1c", 5.64), { ok: true, value: 5.6 });
    assert.equal(validateHealthMarkerValue("fasting_glucose", 1200).ok, false);
    assert.equal(validateHealthMarkerValue("resting_heart_rate", 10).ok, false);
    assert.equal(validateHealthMarkerValue("vo2_max", Number.NaN).ok, false);
  });

  it("formats standard units and signed deltas", () => {
    assert.equal(formatHealthMarkerValue("fasting_glucose", 94), "94 mg/dL");
    assert.equal(formatHealthMarkerValue("hba1c", 5.6), "5.6 %");
    assert.equal(formatHealthMarkerDelta("fasting_glucose", -8), "−8 mg/dL");
    assert.equal(formatHealthMarkerDelta("vitamin_d", 12.4), "+12.4 ng/mL");
    assert.equal(formatHealthMarkerDelta("resting_heart_rate", 0), "0 bpm");
  });

  it("summarizes latest, previous, and delta sorted oldest -> newest", () => {
    const summary = summarizeHealthMarkers([
      { id: "2", key: "hba1c", value: 5.4, unit: "%", at: 2000 },
      { id: "1", key: "hba1c", value: 5.9, unit: "%", at: 1000 },
      { id: "3", key: "vitamin_d", value: 32, unit: "ng/mL", at: 1500 },
    ]);
    assert.equal(summary.hba1c.latest?.value, 5.4);
    assert.equal(summary.hba1c.previous?.value, 5.9);
    assert.equal(Math.round((summary.hba1c.delta ?? 0) * 10) / 10, -0.5);
    assert.equal(summary.vitamin_d.latest?.value, 32);
    assert.equal(summary.vitamin_d.delta, undefined);
    assert.equal(summary.ldl.latest, undefined);
  });
});

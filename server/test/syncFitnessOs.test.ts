import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { dailyInputsSyncSchema, healthMarkersSyncSchema } from "../src/routes/requestSchemas";

describe("Fitness OS sync schemas", () => {
  test("accepts valid monthly dailyInputs buckets and rejects bad keys/bounds", () => {
    const valid = dailyInputsSyncSchema.safeParse({
      "2026-12": {
        "2026-12-20": {
          day: "2026-12-20",
          steps: 8500,
          stepsSource: "health_connect",
          sleepHours: 7.5,
          sleepSource: "manual",
          stress: 3,
          updatedAt: 1734652800000,
        },
      },
    });
    assert.equal(valid.success, true);

    const badSteps = dailyInputsSyncSchema.safeParse({
      "2026-12": {
        "2026-12-20": { day: "2026-12-20", steps: 500_000, updatedAt: 1 },
      },
    });
    assert.equal(badSteps.success, false);

    const badMonthKey = dailyInputsSyncSchema.safeParse({
      "2026-12-01": {},
    });
    assert.equal(badMonthKey.success, false);

    const tooManyMonths = Object.fromEntries(
      Array.from({ length: 37 }, (_, i) => {
        const y = 2020 + Math.floor(i / 12);
        const m = String((i % 12) + 1).padStart(2, "0");
        return [`${y}-${m}`, {}];
      }),
    );
    assert.equal(dailyInputsSyncSchema.safeParse(tooManyMonths).success, false);
  });

  test("accepts valid healthMarkers and rejects unknown keys or oversized notes/arrays", () => {
    const valid = healthMarkersSyncSchema.safeParse([
      { id: "hm_1", key: "hba1c", value: 5.6, unit: "%", at: 1734652800000, note: "Fasting lab" },
      { id: "hm_2", key: "resting_heart_rate", value: 58, unit: "bpm", at: 1734652800000 },
    ]);
    assert.equal(valid.success, true);

    const badKey = healthMarkersSyncSchema.safeParse([
      { id: "hm_1", key: "unknown_marker", value: 5, unit: "x", at: 1 },
    ]);
    assert.equal(badKey.success, false);

    const badNote = healthMarkersSyncSchema.safeParse([
      { id: "hm_1", key: "hba1c", value: 5.6, unit: "%", at: 1, note: "x".repeat(241) },
    ]);
    assert.equal(badNote.success, false);

    const tooMany = Array.from({ length: 1001 }, (_, i) => ({
      id: `hm_${i}`,
      key: "ldl",
      value: 100,
      unit: "mg/dL",
      at: i,
    }));
    assert.equal(healthMarkersSyncSchema.safeParse(tooMany).success, false);
  });
});

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildWeeklySummary } from "./weeklySummary";

describe("buildWeeklySummary", () => {
  const mon1 = new Date(2026, 11, 7, 10, 0, 0).getTime(); // Mon Dec 7 2026
  const wed1 = new Date(2026, 11, 9, 10, 0, 0).getTime();
  const mon2 = new Date(2026, 11, 14, 10, 0, 0).getTime(); // Mon Dec 14 2026
  const tue2 = new Date(2026, 11, 15, 10, 0, 0).getTime();

  it("handles completely empty inputs without coercing missing averages to zero", () => {
    const res = buildWeeklySummary({
      meals: [],
      weighIns: [],
      workoutTimes: [],
      dailyInputs: [],
      measurements: [],
      weekStartsOn: 1,
      now: mon2,
    });
    assert.equal(res.startingWeightKg, undefined);
    assert.equal(res.nowWeeklyAvgWeightKg, undefined);
    assert.equal(res.weightDeltaKg, undefined);
    assert.equal(res.upperWaist.start, undefined);
    assert.equal(res.lowerWaist.start, undefined);
    assert.equal(res.weeks.length, 1);
    assert.equal(res.weeks[0].avgSteps, undefined);
    assert.equal(res.weeks[0].avgSleepHours, undefined);
    assert.equal(res.weeks[0].avgCalories, undefined);
    assert.equal(res.weeks[0].workouts, 0);
  });

  it("aggregates weekly inputs & outputs and computes upper/lower waist deltas", () => {
    const res = buildWeeklySummary({
      meals: [
        { status: "done", createdAt: mon1, totalMacros: { calories: 2000, protein: 140, carbs: 200, fat: 70 } },
        { status: "done", createdAt: wed1, totalMacros: { calories: 2200, protein: 160, carbs: 220, fat: 70 } },
        { status: "done", createdAt: mon2, totalMacros: { calories: 1900, protein: 150, carbs: 190, fat: 60 } },
        { status: "done", estimated: true, createdAt: tue2, totalMacros: { calories: 5000, protein: 10, carbs: 0, fat: 0 } },
      ],
      weighIns: [
        { at: mon1, kg: 80.0 },
        { at: wed1, kg: 79.6 },
        { at: mon2, kg: 79.0 },
      ],
      workoutTimes: [mon1, wed1, mon2],
      dailyInputs: [
        { day: "2026-12-07", steps: 8000, sleepHours: 7, stress: 2, updatedAt: mon1 },
        { day: "2026-12-09", steps: 10000, sleepHours: 8, stress: 4, updatedAt: wed1 },
        { day: "2026-12-14", steps: 9000, sleepHours: 7.5, updatedAt: mon2 },
      ],
      measurements: [
        { at: mon1, neck: 38, waist: 88, hip: 98, upperWaist: 84, lowerWaist: 90 },
        { at: mon2, neck: 38, waist: 86, hip: 97, upperWaist: 82.5, lowerWaist: 88 },
      ],
      weekStartsOn: 1,
      now: tue2,
    });

    assert.equal(res.weeks.length, 2);
    assert.equal(res.startingWeightKg, 80);
    assert.equal(res.nowWeeklyAvgWeightKg, 79);
    assert.equal(res.weightDeltaKg, -1);
    assert.deepEqual(res.upperWaist, { start: 84, now: 82.5, change: -1.5 });
    assert.deepEqual(res.lowerWaist, { start: 90, now: 88, change: -2 });

    const w1 = res.weeks[0];
    assert.equal(w1.weekNumber, 1);
    assert.equal(w1.avgWeightKg, 79.8);
    assert.equal(w1.avgCalories, 2100);
    assert.equal(w1.avgProtein, 150);
    assert.equal(w1.avgSteps, 9000);
    assert.equal(w1.avgSleepHours, 7.5);
    assert.equal(w1.avgStress, 3);
    assert.equal(w1.workouts, 2);
    assert.equal(w1.upperWaistCm, 84);
    assert.equal(w1.lowerWaistCm, 90);

    const w2 = res.weeks[1];
    assert.equal(w2.weekNumber, 2);
    assert.equal(w2.avgCalories, 1900); // estimated meal ignored
    assert.equal(w2.avgStress, undefined);
    assert.equal(w2.workouts, 1);
  });

  it("caps output at maxWeeks (52)", () => {
    const now = new Date(2026, 11, 20, 12, 0, 0).getTime();
    const veryOld = new Date(2024, 0, 1, 12, 0, 0).getTime();
    const res = buildWeeklySummary({
      meals: [],
      weighIns: [{ at: veryOld, kg: 90 }, { at: now, kg: 80 }],
      workoutTimes: [],
      dailyInputs: [],
      measurements: [],
      weekStartsOn: 1,
      now,
      maxWeeks: 52,
    });
    assert.ok(res.weeks.length <= 52);
    assert.equal(res.startingWeightKg, 90);
    assert.equal(res.nowWeeklyAvgWeightKg, 80);
    assert.equal(res.weightDeltaKg, -10);
  });
});

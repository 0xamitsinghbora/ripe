import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { safetyCalorieFloor } from "@/shared/nutrition/computeCalorieTarget";
import { detectPlateau, plateauNote, plateauTrim } from "./plateau";

const DAY = 86_400_000;
const NOW = 100 * DAY;
/** A weigh-in every day for `days` days ending now, from `kg(daysAgo)`. */
const series = (days: number, kg: (ago: number) => number) =>
  Array.from({ length: days }, (_, i) => ({ at: NOW - i * DAY, kg: kg(i) }));

describe("detectPlateau", () => {
  const base = { now: NOW, goal: "lose", loggedDays: 14 };

  it("finds a flat trend of 10 to 14 days", () => {
    const flat = series(25, (ago) => (ago % 2 === 0 ? 76.3 : 76.5));
    assert.deepEqual(detectPlateau({ ...base, weighIns: flat }), { days: 14, aroundKg: 76.4 });
  });

  it("stays quiet during steady loss", () => {
    assert.equal(detectPlateau({ ...base, weighIns: series(25, (ago) => 76 + ago * 0.07) }), null);
  });

  it("ignores gain goals, few weigh-ins and little logging", () => {
    const flat = series(25, () => 76.4);
    assert.equal(detectPlateau({ ...base, goal: "gain", weighIns: flat }), null);
    assert.equal(detectPlateau({ ...base, loggedDays: 3, weighIns: flat }), null);
    const sparse = [{ at: NOW, kg: 76.4 }, { at: NOW - 6 * DAY, kg: 76.4 }, { at: NOW - 13 * DAY, kg: 76.4 }, { at: NOW - 20 * DAY, kg: 76.4 }];
    assert.equal(detectPlateau({ ...base, weighIns: sparse }), null);
    assert.equal(detectPlateau({ ...base, weighIns: [] }), null);
  });

  it("respects cold start, maternity, goalReachedAt, and filters water days", () => {
    const flat = series(25, () => 76.4);
    assert.equal(detectPlateau({ ...base, weighIns: flat, phaseStartedAt: NOW - 10 * DAY }), null);
    assert.equal(detectPlateau({ ...base, weighIns: flat, phaseStartedAt: NOW - 18 * DAY, hasLifestyleCondition: true }), null);
    assert.ok(detectPlateau({ ...base, weighIns: flat, phaseStartedAt: NOW - 22 * DAY, hasLifestyleCondition: true }));
    assert.equal(detectPlateau({ ...base, weighIns: flat, isMaternity: true }), null);
    assert.equal(detectPlateau({ ...base, weighIns: flat, goalReachedAt: NOW - 5 * DAY }), null);

    // Recent water spike days excluded so steady loss underneath is not mistaken for a plateau
    const withWater = series(25, (ago) => (ago <= 3 ? 78.2 : 76 + ago * 0.08));
    assert.equal(
      detectPlateau({ ...base, weighIns: withWater, isWaterDay: (at) => at >= NOW - 3 * DAY }),
      null,
    );
  });

  it("mentions the period only when one is near", () => {
    assert.match(plateauNote(true, "kg"), /before your period/);
    assert.doesNotMatch(plateauNote(false, "kg"), /period/);
    assert.match(plateauNote(false, "kg"), /up to 1\.5 kg/);
    assert.match(plateauNote(false, "lbs"), /up to 3 lbs/);
  });
});

describe("plateauTrim", () => {
  it("takes 100 off, never under the floor", () => {
    assert.deepEqual(plateauTrim(2100, 1200), { from: 2100, to: 2000 });
    assert.deepEqual(plateauTrim(1250, 1200), { from: 1250, to: 1200 });
    assert.equal(plateauTrim(1200, 1200), null);
  });

  it("enforces BMR, teen 1.15x BMR, and maternity safety floors", () => {
    const now = new Date(2026, 5, 1).getTime();
    const tallMale = { sex: "male" as const, weight: 95, height: 1.9, birthDate: new Date(1996, 0, 1).getTime() };
    assert.ok(safetyCalorieFloor(tallMale, 2200, now) > 1900);
    const teenFemale = { sex: "female" as const, weight: 58, height: 1.62, birthDate: new Date(2010, 0, 1).getTime() };
    assert.ok(safetyCalorieFloor(teenFemale, 1900, now) > 1500);
    assert.equal(safetyCalorieFloor({ ...teenFemale, maternity: "pregnant" }, 2100, now), 2100);
  });
});

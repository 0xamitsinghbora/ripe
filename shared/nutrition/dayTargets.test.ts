import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { addDays, dayCalorieTarget, pruneAdjustments, spreadExtraCalories, type DayAdjustment } from "./dayTargets";

const MON = new Date(2027, 0, 4).getTime();

describe("dayCalorieTarget", () => {
  it("adds the day's adjustments to the base", () => {
    const adjustments: DayAdjustment[] = [
      { id: "a", day: MON, kcal: -150, reason: "craving_trim" },
      { id: "b", day: MON, kcal: 600, reason: "festival_day" },
      { id: "c", day: addDays(MON, 1), kcal: -100, reason: "festival_bank" },
    ];
    assert.equal(dayCalorieTarget({ base: 2100, day: MON, adjustments, floor: 1200 }), 2550);
    assert.equal(dayCalorieTarget({ base: 2100, day: addDays(MON, 2), adjustments, floor: 1200 }), 2100);
  });

  it("never goes under the floor", () => {
    const adjustments: DayAdjustment[] = [{ id: "a", day: MON, kcal: -900, reason: "craving_trim" }];
    assert.equal(dayCalorieTarget({ base: 1500, day: MON, adjustments, floor: 1200 }), 1200);
  });

  it("is maintenance while paused, and back to normal on the restart day", () => {
    const pause = { from: MON, until: addDays(MON, 3), reason: "unwell" as const, maintenanceKcal: 2550 };
    const adjustments: DayAdjustment[] = [{ id: "a", day: MON, kcal: -150, reason: "craving_trim" }];
    assert.equal(dayCalorieTarget({ base: 2100, day: MON, adjustments, floor: 1200, pause }), 2550);
    assert.equal(dayCalorieTarget({ base: 2100, day: addDays(MON, 3), adjustments, floor: 1200, pause }), 2100);
  });
});

describe("spreadExtraCalories", () => {
  it("trims the next days by at most 150 each", () => {
    const trims = spreadExtraCalories({ id: "x", extraKcal: 380, day: MON, base: 2100, floor: 1200 });
    assert.deepEqual(trims.map((t) => [t.day, t.kcal]), [
      [addDays(MON, 1), -150],
      [addDays(MON, 2), -150],
      [addDays(MON, 3), -80],
    ]);
  });

  it("lets go of what does not fit in three days", () => {
    const trims = spreadExtraCalories({ id: "x", extraKcal: 2000, day: MON, base: 2100, floor: 1200 });
    assert.equal(trims.length, 3);
    assert.equal(trims.reduce((s, t) => s + t.kcal, 0), -450);
  });

  it("uses 10% of a small target and respects the floor", () => {
    const small = spreadExtraCalories({ id: "x", extraKcal: 300, day: MON, base: 1300, floor: 1200 });
    assert.deepEqual(small.map((t) => t.kcal), [-100, -100, -100]);
    const atFloor = spreadExtraCalories({ id: "x", extraKcal: 300, day: MON, base: 1200, floor: 1200 });
    assert.deepEqual(atFloor, []);
  });

  it("counts trims already on a day and skips paused days", () => {
    const existing: DayAdjustment[] = [{ id: "old", day: addDays(MON, 1), kcal: -850, reason: "craving_trim" }];
    const pause = { from: addDays(MON, 2), until: addDays(MON, 3), reason: "busy" as const, maintenanceKcal: 2500 };
    const trims = spreadExtraCalories({ id: "x", extraKcal: 300, day: MON, base: 2100, floor: 1200, existing, pause });
    assert.deepEqual(trims.map((t) => [t.day, t.kcal]), [
      [addDays(MON, 1), -50],
      [addDays(MON, 3), -150],
    ]);
  });

  it("does nothing for no extra", () => {
    assert.deepEqual(spreadExtraCalories({ id: "x", extraKcal: 0, day: MON, base: 2100, floor: 1200 }), []);
    assert.deepEqual(spreadExtraCalories({ id: "x", extraKcal: -50, day: MON, base: 2100, floor: 1200 }), []);
  });
});

describe("addDays and pruneAdjustments", () => {
  it("steps whole local days", () => {
    assert.equal(new Date(addDays(MON, 7)).getDate(), 11);
    assert.equal(new Date(addDays(MON, -4)).getMonth(), 11);
  });

  it("drops past days", () => {
    const list: DayAdjustment[] = [
      { id: "a", day: addDays(MON, -1), kcal: -150, reason: "craving_trim" },
      { id: "b", day: MON, kcal: -150, reason: "craving_trim" },
    ];
    assert.deepEqual(pruneAdjustments(list, MON).map((a) => a.id), ["b"]);
  });
});

describe("weekend banking", () => {
  const friday = new Date(2026, 11, 18).getTime();
  const saturday = addDays(friday, 1);
  const sunday = addDays(friday, 2);
  const on = (day: number, base: number) =>
    dayCalorieTarget({ base, day, adjustments: [], floor: 1600, weekendBanking: true });

  it("holds 150 back on weekdays and gives it all on Saturday", () => {
    assert.equal(on(friday, 2100), 1950);
    assert.equal(on(saturday, 2100), 2850);
    assert.equal(on(sunday, 2100), 2100);
  });

  it("banks less near the floor, and nothing under it", () => {
    assert.equal(on(friday, 1650), 1600);
    assert.equal(on(saturday, 1650), 1900);
    assert.equal(on(friday, 1600), 1600);
    assert.equal(on(saturday, 1600), 1600);
  });

  it("accounts for weekendBanking inside spreadExtraCalories", () => {
    const thursday = addDays(friday, -1);
    // Base 1750, floor 1600 -> Friday holds 150 (1600 = floor, 0 room!), Saturday gets +750 (2500).
    const trims = spreadExtraCalories({
      id: "wk",
      extraKcal: 300,
      day: thursday,
      base: 1750,
      floor: 1600,
      weekendBanking: true,
    });
    assert.deepEqual(
      trims.map((t) => [t.day, t.kcal]),
      [
        [saturday, -150],
        [sunday, -150],
      ],
    );
  });
});

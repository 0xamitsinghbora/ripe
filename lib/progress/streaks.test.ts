import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { addLocalDays, dayOf, getStreak, isMilestone, wakingDayEnd, wakingDayStart } from "./streaks";

const at = (year: number, month: number, day: number, hour: number, minute = 0) =>
  new Date(year, month - 1, day, hour, minute, 0, 0).getTime();

describe("streaks timezone, midnight rollover & DST boundaries", () => {
  test("rolls over at exact local midnight when rolloverMinutes is 0", () => {
    const beforeMidnight = at(2026, 12, 25, 23, 59);
    const afterMidnight = at(2026, 12, 26, 0, 0);
    assert.notEqual(dayOf(beforeMidnight, 0), dayOf(afterMidnight, 0));
    assert.equal(addLocalDays(dayOf(beforeMidnight, 0), 1), dayOf(afterMidnight, 0));
  });

  test("groups night-shift meals logged before rollover into the previous waking day", () => {
    // Rollover at 04:00 (240 minutes)
    const lateMeal = at(2026, 12, 26, 3, 59);
    const earlyNextDayMeal = at(2026, 12, 26, 4, 0);
    const dec25 = at(2026, 12, 25, 0, 0);
    const dec26 = at(2026, 12, 26, 0, 0);

    assert.equal(dayOf(lateMeal, 240), dec25);
    assert.equal(dayOf(earlyNextDayMeal, 240), dec26);
    assert.equal(wakingDayStart(dec25, 240), at(2026, 12, 25, 4, 0));
    assert.equal(wakingDayEnd(dec25, 240), at(2026, 12, 26, 4, 0));

    // At 02:30 on Dec 26 with a 04:00 rollover, "today" is still Dec 25.
    const streak = getStreak(
      [
        { status: "done", createdAt: at(2026, 12, 24, 18, 0) },
        { status: "done", createdAt: lateMeal },
      ],
      at(2026, 12, 26, 2, 30),
      240,
    );
    assert.equal(streak.current, 2);
    assert.equal(streak.isTodayLogged, true);
    assert.equal(streak.isAtRisk, false);
  });

  test("preserves streaks across DST-like calendar transitions and month/year boundaries", () => {
    // Dec 30 -> Dec 31 -> Jan 1 -> Jan 2
    const dec30 = at(2026, 12, 30, 12, 0);
    const dec31 = at(2026, 12, 31, 20, 0);
    const jan1 = at(2027, 1, 1, 9, 0);
    const streak = getStreak(
      [
        { status: "done", createdAt: dec30 },
        { status: "done", createdAt: dec31 },
        { status: "done", createdAt: jan1 },
      ],
      at(2027, 1, 2, 8, 0),
    );
    assert.equal(streak.current, 3);
    assert.equal(streak.best, 3);
    assert.equal(streak.isTodayLogged, false);
    assert.equal(streak.isAtRisk, true);
    assert.equal(isMilestone(streak.current), true);
  });

  test("bridges paused/skipped days without resetting current or best streak", () => {
    const skipped = new Set([dayOf(at(2026, 12, 24, 12, 0))]);
    const streak = getStreak(
      [
        { status: "done", createdAt: at(2026, 12, 23, 12, 0) },
        { status: "done", createdAt: at(2026, 12, 25, 12, 0) },
        { status: "deleted", createdAt: at(2026, 12, 26, 12, 0) },
      ],
      at(2026, 12, 26, 12, 0),
      0,
      skipped,
    );
    assert.equal(streak.current, 2);
    assert.equal(streak.best, 2);
    assert.equal(streak.isTodayLogged, false);
  });

  test("addLocalDays lands strictly at local 00:00 across DST spring/fall months", () => {
    const march = at(2026, 3, 7, 0, 0);
    const next = addLocalDays(march, 2);
    const d = new Date(next);
    assert.equal(d.getFullYear(), 2026);
    assert.equal(d.getMonth(), 2);
    assert.equal(d.getDate(), 9);
    assert.equal(d.getHours(), 0);
    assert.equal(d.getMinutes(), 0);

    const nov = at(2026, 10, 31, 0, 0);
    const nextNov = addLocalDays(nov, 2);
    const dNov = new Date(nextNov);
    assert.equal(dNov.getFullYear(), 2026);
    assert.equal(dNov.getMonth(), 10);
    assert.equal(dNov.getDate(), 2);
    assert.equal(dNov.getHours(), 0);
    assert.equal(dNov.getMinutes(), 0);
  });
});

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { addLocalDays } from "@/lib/progress/streaks";
import { maintenanceFor, pauseIsOver, pausedDaysSoFar, restartDay } from "./planPause";

// Wednesday 15 Jan 2025.
const WED = new Date(2025, 0, 15).getTime();
const pause = { from: WED, until: addLocalDays(WED, 5), reason: "unwell" as const, maintenanceKcal: 2400 };

describe("plan pause", () => {
  it("picks the restart day", () => {
    assert.equal(restartDay({ kind: "in_3_days" }, WED), addLocalDays(WED, 3));
    assert.equal(new Date(restartDay({ kind: "monday" }, WED)).getDay(), 1);
    assert.equal(restartDay({ kind: "monday" }, WED), addLocalDays(WED, 5));
    const monday = addLocalDays(WED, 5);
    assert.equal(restartDay({ kind: "monday" }, monday), addLocalDays(monday, 7));
  });

  it("keeps a picked date within 1 day to 4 weeks", () => {
    assert.equal(restartDay({ kind: "date", day: addLocalDays(WED, 60) }, WED), addLocalDays(WED, 28));
    assert.equal(restartDay({ kind: "date", day: WED }, WED), addLocalDays(WED, 1));
  });

  it("lists the days paused so far and knows when it's over", () => {
    assert.deepEqual(pausedDaysSoFar(pause, addLocalDays(WED, 1)), [WED, addLocalDays(WED, 1)]);
    assert.equal(pausedDaysSoFar(pause, addLocalDays(WED, 30)).length, 5);
    assert.equal(pauseIsOver(pause, addLocalDays(WED, 4)), false);
    assert.equal(pauseIsOver(pause, addLocalDays(WED, 5)), true);
    assert.equal(pauseIsOver(undefined, WED), false);
  });
});

describe("maintenanceFor", () => {
  it("uses the measured burn, else the target plus the goal's gap", () => {
    assert.equal(maintenanceFor({ burnKcal: 2547, targetKcal: 2000, goal: "lose" }), 2550);
    assert.equal(maintenanceFor({ targetKcal: 2000, goal: "lose" }), 2500);
    assert.equal(maintenanceFor({ targetKcal: 2800, goal: "gain" }), 2500);
    assert.equal(maintenanceFor({ targetKcal: 2200 }), 2200);
  });
});

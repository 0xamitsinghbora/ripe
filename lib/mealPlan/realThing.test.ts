import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { addDays } from "@/shared/nutrition/dayTargets";
import { realThingOffer } from "./realThing";

const DAY = new Date(2027, 2, 1).getTime();
const base = { id: "c1", day: DAY, base: 2100, floor: 1200 };

describe("realThingOffer", () => {
  it("trims tomorrow when one day covers it", () => {
    const offer = realThingOffer({ ...base, usualCalories: 720, plannedCalories: 610 });
    assert.equal(offer.extra, 110);
    assert.equal(offer.note, "We'll trim tomorrow by 110.");
    assert.deepEqual(offer.trims.map((t) => [t.day, t.kcal]), [[addDays(DAY, 1), -110]]);
  });

  it("spreads a bigger extra over a few days", () => {
    const offer = realThingOffer({ ...base, usualCalories: 1000, plannedCalories: 610 });
    assert.equal(offer.trims.length, 3);
    assert.equal(offer.note, "We'll trim the next 3 days by about 130 each.");
  });

  it("asks nothing for a small extra", () => {
    const offer = realThingOffer({ ...base, usualCalories: 680, plannedCalories: 610 });
    assert.deepEqual(offer.trims, []);
    assert.equal(offer.note, "It fits your day as it is.");
  });

  it("does not cut when the next days are already at the floor", () => {
    const offer = realThingOffer({ ...base, base: 1200, usualCalories: 900, plannedCalories: 500 });
    assert.deepEqual(offer.trims, []);
    assert.equal(offer.note, "Enjoy it. We won't cut your next days.");
  });
});

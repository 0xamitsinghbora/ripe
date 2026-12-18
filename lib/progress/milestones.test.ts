import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { milestoneCopy, milestoneReached, milestoneSentence } from "./milestones";
import { trendWeightAt } from "./trendWeight";

const base = { goal: "lose" as const, startKg: 80, shown: [] as number[] };

describe("milestoneReached", () => {
  it("fires at 5, 10 and 15 percent", () => {
    assert.equal(milestoneReached({ ...base, previousTrendKg: 76.1, newTrendKg: 76 }), 5);
    assert.equal(milestoneReached({ ...base, previousTrendKg: 72.2, newTrendKg: 71.9 }), 10);
    assert.equal(milestoneReached({ ...base, previousTrendKg: 68.1, newTrendKg: 68 }), 15);
    assert.equal(milestoneReached({ ...base, previousTrendKg: 77, newTrendKg: 76.5 }), null);
  });

  it("shows each once, even crossing back and forth", () => {
    assert.equal(milestoneReached({ ...base, shown: [5], previousTrendKg: 76.2, newTrendKg: 75.9 }), null);
  });

  it("picks the highest when a jump crosses two", () => {
    assert.equal(milestoneReached({ ...base, previousTrendKg: 77, newTrendKg: 71.5 }), 10);
  });

  it("has no milestones for gain or keep goals", () => {
    assert.equal(milestoneReached({ ...base, goal: "gain", previousTrendKg: 77, newTrendKg: 75 }), null);
    assert.equal(milestoneReached({ ...base, goal: undefined, previousTrendKg: 77, newTrendKg: 75 }), null);
  });

  it("words the milestone and the condition sentence", () => {
    assert.deepEqual(milestoneCopy(5, 80.4, 76.4, 7), {
      title: "You've lost 5% of your body weight",
      lead: "80.4 to 76.4 kg in 7 weeks.",
    });
    assert.match(milestoneSentence(["pcos"]), /PCOS/);
    assert.match(milestoneSentence(undefined), /blood pressure/);
  });
});

describe("trendWeightAt", () => {
  const DAY = 86_400_000;
  it("averages the last 7 days", () => {
    const ins = [{ at: 0, kg: 90 }, { at: 8 * DAY, kg: 80 }, { at: 9 * DAY, kg: 81 }];
    assert.equal(trendWeightAt(ins, 9 * DAY), 80.5);
    assert.equal(trendWeightAt(ins, 20 * DAY), undefined);
  });
});

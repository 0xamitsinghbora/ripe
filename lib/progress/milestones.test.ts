import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { milestoneCopy, milestonePlace, milestoneReached, milestoneSentence, milestoneShareText, newMilestone } from "./milestones";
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

describe("newMilestone", () => {
  const DAY = 86_400_000;
  const path = [
    { at: 0, kg: 80 },
    { at: 30 * DAY, kg: 76.4 },
    { at: 31 * DAY, kg: 75.2 },
  ];

  it("comes from the newest weigh-in, once", () => {
    assert.equal(newMilestone({ goal: "lose", weighIns: path, shown: [], now: 31 * DAY }), 5);
    assert.equal(newMilestone({ goal: "lose", weighIns: path, shown: [5], now: 31 * DAY }), null);
  });

  it("is nothing for an old weigh-in, or the first one", () => {
    assert.equal(newMilestone({ goal: "lose", weighIns: path, shown: [], now: 40 * DAY }), null);
    assert.equal(newMilestone({ goal: "lose", weighIns: path.slice(0, 1), shown: [], now: 0 }), null);
  });

  it("scopes to phaseStartedAt and ignores water days so Day 1 spikes don't trigger false milestones", () => {
    const spiked = [
      { at: 0, kg: 82 }, // period water spike on Day 1
      { at: 1 * DAY, kg: 80 },
      { at: 2 * DAY, kg: 80 },
      { at: 14 * DAY, kg: 77.6 },
      { at: 15 * DAY, kg: 77.6 },
    ];
    // Raw Day 1 = 82 would make 77.6 look like 5.37% lost; filtered start trend = 80 -> 3.0% lost.
    assert.equal(
      newMilestone({
        goal: "lose",
        weighIns: spiked,
        shown: [],
        now: 15 * DAY,
        phaseStartedAt: 0,
        isWaterDay: (at) => at === 0,
      }),
      null,
    );
  });
});

describe("milestonePlace", () => {
  it("counts the stops before the goal, and the goal", () => {
    assert.deepEqual(milestonePlace(5, 80, 64), { number: 1, total: 4 });
    assert.deepEqual(milestonePlace(10, 80, 70), { number: 2, total: 3 });
    assert.deepEqual(milestonePlace(5, 80, undefined), { number: 1, total: 4 });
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

it("milestoneShareText: no numbers unless given", () => {
  assert.doesNotMatch(milestoneShareText(), /\d/);
  assert.equal(
    milestoneShareText(milestoneCopy(5, 80.4, 76.4, 7)),
    "I've lost 5% of my body weight: 80.4 to 76.4 kg in 7 weeks, one meal at a time, with Ripe.",
  );
});

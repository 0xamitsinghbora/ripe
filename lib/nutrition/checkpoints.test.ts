import assert from "node:assert/strict";
import test from "node:test";
import { advanceJourney, getCheckpoints, getDisplayCheckpoints, getJourneyView, startJourney, syncJourney } from "@/shared/nutrition/checkpoints";

void test("each phase splits into stretches of about two months, numbered across the journey", () => {
  const checkpoints = getCheckpoints(90, [
    { plan: "lose", goal: "lose", targetWeight: 78.4, weeklyRateKg: 0.63, weeks: 20 },
    { plan: "recomp", goal: "maintain", targetWeight: 78, weeklyRateKg: 0, weeks: 22 },
  ]);
  assert.ok(checkpoints);
  assert.deepEqual(
    checkpoints.map((c) => [c.number, c.phaseIndex, c.week]),
    [[1, 0, 7], [2, 0, 13], [3, 0, 20], [4, 1, 27], [5, 1, 35], [6, 1, 42]],
  );
  assert.equal(checkpoints[2].weight, 78.4);
  assert.ok(Math.abs(checkpoints[0].change - (78.4 - 90) / 3) < 1e-9);
  assert.deepEqual(checkpoints.map((c) => c.isGoal), [false, false, false, false, false, true]);
});

void test("a short phase still gets one checkpoint, and a long one at most four", () => {
  const checkpoints = getCheckpoints(84, [
    { plan: "lose", goal: "lose", targetWeight: 83.6, weeklyRateKg: 0.5, weeks: 2 },
    { plan: "recomp", goal: "gain", targetWeight: 86, weeklyRateKg: 0.03, weeks: 83 },
  ]);
  assert.equal(checkpoints?.filter((c) => c.phaseIndex === 0).length, 1);
  assert.equal(checkpoints.filter((c) => c.phaseIndex === 1).length, 4);
  assert.equal(checkpoints.at(-1)?.week, 85);
});

void test("no checkpoints when a phase has no length", () => {
  assert.equal(
    getCheckpoints(90, [{ plan: "lose", goal: "lose", targetWeight: 70, weeklyRateKg: 0.5, weeks: undefined }]),
    undefined,
  );
  assert.deepEqual(getCheckpoints(90, []), []);
});

void test("shown checkpoints add up: each change is the difference of the shown weights", () => {
  const kg = (v: number) => v;
  for (const [from, to, weeks] of [
    [80, 73, 24],
    [80, 72, 24],
    [75, 56, 32],
  ] as const) {
    const raw = getCheckpoints(from, [{ plan: "lose", goal: "lose", targetWeight: to, weeklyRateKg: 0.5, weeks }]);
    assert.ok(raw);
    const rows = getDisplayCheckpoints(from, raw, kg);
    let prev: number = from;
    for (const row of rows) {
      assert.equal(prev + row.shownChange, row.shownWeight, `${from}->${to}`);
      prev = row.shownWeight;
    }
    assert.equal(rows.reduce((sum, r) => sum + r.shownChange, 0), to - from, `${from}->${to} total`);
  }
  // In pounds too.
  const raw = getCheckpoints(80, [{ plan: "lose", goal: "lose", targetWeight: 72, weeklyRateKg: 0.5, weeks: 24 }]);
  assert.ok(raw);
  const lbs = getDisplayCheckpoints(80, raw, (v) => v * 2.20462);
  const lastLbs = lbs.at(-1);
  assert.ok(lastLbs);
  assert.equal(lbs.reduce((sum, r) => sum + r.shownChange, 0), lastLbs.shownWeight - Math.round(80 * 2.20462));
});

void test("a recomp's steady checkpoints merge into one row, ending on the goal", () => {
  const raw = getCheckpoints(80, [
    { plan: "lose", goal: "lose", targetWeight: 73, weeklyRateKg: 0.5, weeks: 14 },
    { plan: "recomp", goal: "maintain", targetWeight: 73, weeklyRateKg: 0, weeks: 32 },
  ]);
  assert.ok(raw);
  assert.equal(raw.filter((c) => c.phaseIndex === 1).length, 4);
  const rows = getDisplayCheckpoints(80, raw, (v) => v);
  const recompRows = rows.filter((r) => r.phaseIndex === 1);
  assert.equal(recompRows.length, 1);
  assert.equal(recompRows[0].isGoal, true);
  assert.equal(recompRows[0].shownWeight, 73);
  assert.deepEqual(rows.map((r) => r.number), rows.map((_, i) => i + 1));
});

const WEEK = 7 * 24 * 60 * 60 * 1000;
const cut = { plan: "lose", goal: "lose", targetWeight: 78.4, weeklyRateKg: 0.63, weeks: 20 } as const;
const recomp = { plan: "recomp", goal: "maintain", targetWeight: 78, weeklyRateKg: 0, weeks: 22 } as const;
const start = { weight: 90, phases: [cut, recomp], phaseStartedAt: 0 };

void test("checkpoints are passed on the scale while cutting, and by time at a steady weight", () => {
  const journey = startJourney(start);
  assert.ok(journey);
  assert.equal(journey.ahead.length, 6);
  // 86.1 kg is the first checkpoint: 86.3 is close enough, 87 isn't.
  assert.equal(advanceJourney(journey, { ...start, weight: 87 }, WEEK).reached, 0);
  assert.equal(advanceJourney(journey, { ...start, weight: 86.3 }, WEEK).reached, 1);
  // The recomp's checkpoints wait for the recomp, even below their weight.
  assert.equal(advanceJourney(journey, { ...start, weight: 77 }, WEEK).reached, 3);
  // Recomp started (step 1): its first checkpoint comes 7 weeks in.
  const inRecomp = { ...start, weight: 78.2, phases: [recomp], stepsDone: 1, phaseStartedAt: 100 * WEEK };
  assert.equal(advanceJourney(journey, inRecomp, 106 * WEEK).reached, 3);
  assert.equal(advanceJourney(journey, inRecomp, 108 * WEEK).reached, 4);
  // The goal waits for the plan to say it's reached.
  assert.equal(advanceJourney(journey, inRecomp, 200 * WEEK).reached, 5);
  assert.equal(advanceJourney(journey, { ...inRecomp, phases: [], stepsDone: 2, goalReachedAt: 1 }, 0).reached, 6);
});

void test("re-timing or finishing a phase keeps the checkpoints; a new goal weight rebuilds them, keeping what was won", () => {
  const before = { ...start, weight: 86, journey: startJourney(start) };
  const passed = syncJourney(before, before, WEEK);
  assert.equal(passed?.reached, 1);
  const saved = { ...before, journey: passed };
  // Re-timed: same checkpoints.
  const retimed = syncJourney(saved, { ...saved, phases: [{ ...cut, weeks: 24 }, recomp] }, WEEK);
  assert.deepEqual(retimed, passed);
  // More fat loss added: rebuilt from today, the one reached still counts.
  const extended = syncJourney(
    saved,
    { ...saved, phases: [{ ...cut, targetWeight: 75 }, { ...recomp, targetWeight: 74.6 }] },
    WEEK,
  );
  assert.equal(extended?.reached, 1);
  assert.equal(extended.ahead[0].fromWeight, 86);
  // The cut finished: its checkpoints all count, the recomp's stay as planned.
  const next = syncJourney(saved, { ...saved, weight: 78.3, phases: [recomp], stepsDone: 1, phaseStartedAt: 30 * WEEK }, 30 * WEEK);
  assert.equal(next?.reached, 3);
  assert.equal(next.ahead.length, 3);
});

void test("the home card shows the next checkpoint, how far, and the share done", () => {
  const view = getJourneyView({ ...start, weight: 88, journey: startJourney(start) }, WEEK);
  assert.ok(view);
  assert.equal(view.number, 1);
  assert.equal(view.total, 6);
  assert.deepEqual(view.left, { kind: "kg", amount: 1.9 });
  assert.ok(Math.abs(view.progress - 2 / 3.9) < 0.01);
  const steady = getJourneyView(
    { weight: 78.2, phases: [recomp], stepsDone: 1, phaseStartedAt: 0, journey: { reached: 3, ahead: startJourney({ ...start, weight: 78.4, phases: [recomp], stepsDone: 1 })!.ahead } },
    3 * WEEK,
  );
  assert.equal(steady?.number, 4);
  assert.deepEqual(steady.left, { kind: "weeks", amount: 4 });
  assert.equal(getJourneyView({ weight: 80, phases: [] }, 0), undefined);
});

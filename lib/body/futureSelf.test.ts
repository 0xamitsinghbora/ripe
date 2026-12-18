import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getLookForFat } from "@/lib/body/assessBody";
import { bodyFatAt, futureSelfSteps } from "./futureSelf";

const WEEK = 7 * 86_400_000;
const now = 1_800_000_000_000;
const phase = (goal: "lose" | "gain", targetWeight: number, weeks: number) =>
  ({ plan: goal === "lose" ? "cut" : "bulk", goal, targetWeight, weeks, weeklyRateKg: 0.5 }) as never;

describe("futureSelfSteps", () => {
  it("losing: today, each new band, and the goal", () => {
    const steps = futureSelfSteps({
      data: { sex: "male", weight: 90, phases: [phase("lose", 75, 30)] },
      nowKg: 90,
      bodyFat: 30,
      start: now,
      now,
    });
    assert.equal(steps[0].weightKg, 90);
    assert.equal(steps.at(-1)?.weightKg, 75);
    assert.ok(steps.length >= 2);
    for (let i = 1; i < steps.length - 1; i++) assert.notEqual(steps[i].look, steps[i - 1].look);
    assert.ok(steps.every((s, i) => i === 0 || s.at > steps[i - 1].at));
  });

  it("gaining moves fat up more slowly", () => {
    assert.ok(bodyFatAt(70, 15, 75) > 15);
    assert.ok(bodyFatAt(70, 15, 75) < bodyFatAt(70, 15, 70) + 3.5);
    const steps = futureSelfSteps({
      data: { sex: "male", weight: 70, phases: [phase("gain", 75, 20)] },
      nowKg: 70,
      bodyFat: 15,
      start: now,
      now,
    });
    assert.equal(steps.at(-1)?.weightKg, 75);
  });

  it("keeping weight, or a goal already reached, is one step", () => {
    const keep = futureSelfSteps({ data: { sex: "female", weight: 60, phases: [] }, nowKg: 60, bodyFat: 28, start: now, now });
    assert.deepEqual(keep, [{ weightKg: 60, at: now, look: getLookForFat("female", 28) }]);
    const done = futureSelfSteps({
      data: { sex: "female", weight: 60, phases: [phase("lose", 55, 10)], goalReachedAt: now - WEEK },
      nowKg: 55,
      bodyFat: 25,
      start: now,
      now,
    });
    assert.equal(done.length, 1);
  });
});

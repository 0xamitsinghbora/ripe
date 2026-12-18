import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { DoubleProgressionRecommendation } from "@/shared/api";
import { EXERCISE_LIBRARY } from "@/shared/planning/exerciseLibrary";
import { capToDumbbells, usesOnlyDumbbells } from "./dumbbellCap";

const rec = (kg: number, reps = 10, delta = 2): DoubleProgressionRecommendation => ({
  action: "increase_weight",
  nextTargetWeightKg: kg,
  nextTargetReps: reps,
  deltaKg: delta,
  reason: "Add weight",
});
const goblet = EXERCISE_LIBRARY.find((e) => e.id === "goblet-squat")!.name;
const barbell = EXERCISE_LIBRARY.find((e) => e.equipment.includes("barbell"))!.name;

describe("capToDumbbells", () => {
  it("knows dumbbell-only exercises", () => {
    assert.equal(usesOnlyDumbbells(goblet), true);
    assert.equal(usesOnlyDumbbells(barbell), false);
    assert.equal(usesOnlyDumbbells("Unknown move"), false);
  });

  it("caps a dumbbell target and asks for reps instead", () => {
    const out = capToDumbbells({ [`${goblet}::8-12`]: rec(22, 10, 2) }, 20);
    const capped = out[`${goblet}::8-12`];
    assert.equal(capped.nextTargetWeightKg, 20);
    assert.equal(capped.nextTargetReps, 12);
    assert.equal(capped.deltaKg, 0);
    assert.match(capped.reason, /heaviest dumbbell, so aim for 12 reps/);
  });

  it("switches to slower lowering once reps are high", () => {
    const out = capToDumbbells({ [`${goblet}::8-12`]: rec(22, 19) }, 20);
    assert.equal(out[`${goblet}::8-12`].nextTargetReps, 20);
    assert.match(out[`${goblet}::8-12`].reason, /3 seconds/);
  });

  it("leaves other exercises, lighter targets and no limit alone", () => {
    const targets = { [`${barbell}::5`]: rec(60), [`${goblet}::10`]: rec(16) };
    assert.deepEqual(capToDumbbells(targets, 20), targets);
    const heavy = { [`${goblet}::10`]: rec(40) };
    assert.deepEqual(capToDumbbells(heavy, undefined), heavy);
  });
});

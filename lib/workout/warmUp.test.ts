import assert from "node:assert/strict";
import { it } from "node:test";
import { routineMinutes, warmUpMoves } from "./warmUp";

it("warms up what the workout uses", () => {
  assert.equal(warmUpMoves(["Chest", "Triceps"]), "arm circles, shoulder rolls");
  assert.equal(warmUpMoves(["Quads"]), "leg swings, slow squats");
  assert.equal(warmUpMoves(["Back", "Glutes"]), "arm circles, slow squats");
  assert.equal(warmUpMoves(["Core"]), "march on the spot, hip circles");
});

it("avoids squats when knee or lower-back injury is set (ISSUE-0100)", () => {
  assert.doesNotMatch(warmUpMoves(["Back", "Glutes"], ["knee_pain", "lower_back_injury"]), /squat/i);
  assert.doesNotMatch(warmUpMoves(["Quads"], ["knee_pain"]), /squat/i);
  assert.doesNotMatch(warmUpMoves(["Back", "Glutes"], ["lower_back_injury"]), /squat/i);
});

it("guesses a routine's length from its sets and rests", () => {
  const ex = { targetSets: 3, restTimerSeconds: 120 };
  assert.equal(routineMinutes([ex, ex], 5), 20);
  assert.equal(routineMinutes([], 0), 5);
});

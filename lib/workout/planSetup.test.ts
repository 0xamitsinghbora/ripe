import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  avoidSummary,
  equipmentSummary,
  focusForGoal,
  frequencyForDays,
  levelSummary,
  nearestLength,
  nextDumbbellLimit,
  planGoalOf,
  planPitch,
  trainingDaysOf,
  workoutMakingSteps,
} from "./planSetup";

describe("planPitch", () => {
  const base = { trainingWeekdays: [1, 3, 5], workoutSessionMinutes: 45 };
  it("names the level when nothing hurts", () => {
    assert.equal(planPitch(base), "3 days, 45 minutes, built for your level.");
    assert.equal(planPitch({ ...base, injuries: [] }), "3 days, 45 minutes, built for your level.");
  });
  it("names one sore joint, or two", () => {
    assert.equal(planPitch({ ...base, injuries: ["knee_pain"] }), "3 days, 45 minutes, built around your knees.");
    assert.equal(
      planPitch({ ...base, injuries: ["knee_pain", "lower_back_injury"] }),
      "3 days, 45 minutes, built around your knees and lower back.",
    );
  });
  it("works without a profile and for one day", () => {
    assert.equal(planPitch(undefined), "4 days, 60 minutes, built for your level.");
    assert.match(planPitch({ ...base, trainingWeekdays: [6] }), /^1 day, /);
  });
});

describe("plan goal", () => {
  it("reads the saved style with the weight goal", () => {
    assert.equal(planGoalOf({ goal: "lose" }), "lose");
    assert.equal(planGoalOf({ goal: "lose", trainingFocus: "hypertrophy" }), "build");
    assert.equal(planGoalOf({ goal: "maintain", trainingFocus: "fitness" }), "fit");
    assert.equal(planGoalOf(undefined), "build");
  });
  it("keeps strength while building", () => {
    assert.equal(focusForGoal("build", "strength"), "strength");
    assert.equal(focusForGoal("build", undefined), "hypertrophy");
    assert.equal(focusForGoal("lose", "strength"), "fitness");
  });
});

describe("days and time", () => {
  it("uses the picked days, else a spread", () => {
    assert.deepEqual(trainingDaysOf({ trainingWeekdays: [2, 6] }), [2, 6]);
    assert.deepEqual(trainingDaysOf({ trainingWeekdays: [], weeklyWorkouts: "0-2" }), [1, 4]);
    assert.equal(trainingDaysOf({ weeklyWorkouts: "6+" }).length, 6);
  });
  it("turns a count into a frequency", () => {
    assert.deepEqual([1, 2, 3, 5, 6, 7].map(frequencyForDays), ["0-2", "0-2", "3-5", "3-5", "6+", "6+"]);
  });
  it("snaps an old length to one offered", () => {
    assert.equal(nearestLength(90), 60);
    assert.equal(nearestLength(50), 45);
    assert.equal(nearestLength(undefined), 60);
  });
});

describe("summaries", () => {
  it("names equipment", () => {
    assert.equal(equipmentSummary(["bodyweight"], 12, "kg"), "No equipment");
    assert.equal(equipmentSummary(["barbell", "dumbbell", "machine", "cable"], undefined, "kg"), "Full gym");
    assert.equal(equipmentSummary(["dumbbell", "band"], 12, "kg"), "Dumbbells to 12 kg, bands");
    assert.equal(equipmentSummary(["band"], 12, "kg"), "Bands");
  });
  it("names joints and level", () => {
    assert.equal(avoidSummary([]), "Nothing");
    assert.equal(avoidSummary(["knee_pain", "lower_back_injury"]), "Knees, lower back");
    assert.equal(levelSummary("intermediate", "11 to 20"), "Intermediate · 11 to 20 push-ups");
    assert.equal(levelSummary(undefined, undefined), "Beginner");
  });
  it("only claims what the plan did", () => {
    assert.equal(workoutMakingSteps({ injuries: ["knee_pain"] })[1], "Left out moves that load your knees");
    assert.equal(workoutMakingSteps({ injuries: [] })[1], "Balanced the muscles you train");
    assert.equal(workoutMakingSteps({ trainingWeekdays: [1, 3, 5] })[3], "Spread 3 days across your week");
  });
});

describe("nextDumbbellLimit", () => {
  it("steps 1 kg to 10, then 2 kg", () => {
    assert.equal(nextDumbbellLimit(9, 1, "kg"), 10);
    assert.equal(nextDumbbellLimit(10, 1, "kg"), 12);
    assert.equal(nextDumbbellLimit(12, -1, "kg"), 10);
    assert.equal(nextDumbbellLimit(10, -1, "kg"), 9);
  });
  it("starts at 12 kg, and goes back to no limit", () => {
    assert.equal(nextDumbbellLimit(undefined, 1, "kg"), 12);
    assert.equal(nextDumbbellLimit(1, -1, "kg"), undefined);
    assert.equal(nextDumbbellLimit(60, 1, "kg"), 60);
  });
});

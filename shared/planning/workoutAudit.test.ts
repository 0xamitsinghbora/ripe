import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { auditWorkout } from "./workoutAudit";

describe("auditWorkout", () => {
  it("flags spot-reduction myth claims deterministically", () => {
    const report = auditWorkout(
      {
        title: "Melt belly fat in 7 days ab circuit",
        exercises: [{ rawName: "Plank", sets: 3, reps: "45s", restSeconds: 60 }],
        claims: [{ claim: "This melts lower belly fat fast" }],
      },
      { level: "beginner" },
    );
    assert.equal(report.verdict, "modify");
    assert.ok(report.flags.some((f) => f.kind === "myth_claim"));
  });

  it("flags excessive sets and suggests trimming", () => {
    const report = auditWorkout(
      {
        title: "Chest blaster",
        exercises: [
          { rawName: "Push-Up", sets: 9, reps: "15", restSeconds: 60 },
          { rawName: "Dumbbell Bench Press", sets: 9, reps: "12", restSeconds: 60 },
        ],
        claims: [],
      },
      { level: "beginner", equipment: ["bodyweight", "dumbbell"] },
    );
    assert.equal(report.verdict, "skip_or_caution");
    assert.ok(report.flags.some((f) => f.kind === "excessive_volume"));
    assert.ok(report.flags.some((f) => f.suggestedFix?.type === "trim_sets"));
  });

  it("flags recent pain notes merged client-side", () => {
    const report = auditWorkout(
      {
        title: "Upper day",
        exercises: [{ rawName: "Overhead Press", sets: 3, reps: "8", restSeconds: 90 }],
        claims: [],
      },
      { level: "intermediate" },
      { recentPainNotes: [{ exerciseName: "Overhead Press", note: "left shoulder pinched" }] },
    );
    assert.equal(report.verdict, "skip_or_caution");
    assert.ok(report.flags.some((f) => f.kind === "pain_history"));
  });

  it("returns good_fit for balanced bodyweight beginner workout", () => {
    const report = auditWorkout(
      {
        title: "Full body basics",
        exercises: [
          { rawName: "Push-Up", exerciseId: "push_up", sets: 3, reps: "10", restSeconds: 90 },
          { rawName: "Inverted Row", exerciseId: "inverted_row", sets: 3, reps: "10", restSeconds: 90 },
        ],
        claims: [],
      },
      { level: "beginner", equipment: ["bodyweight"] },
    );
    assert.equal(report.verdict, "good_fit");
    assert.equal(report.flags.filter((f) => f.severity !== "info").length, 0);
  });
});

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { EXERCISE_LIBRARY } from "@/shared/planning/exerciseLibrary";
import { gentlerSession, periodDayOf } from "./periodDay";

const at = (iso: string) => new Date(`${iso}T12:00:00`).getTime();
const log = { enabled: true, periods: [{ start: "2025-03-10", flow: "medium" as const }] };
const squat = EXERCISE_LIBRARY.find((e) => e.fatigue === 3)!.name;
const day = {
  name: "Lower",
  focus: "Legs",
  exercises: [
    { name: squat, sets: 4, reps: "5", restSeconds: 180 },
    { name: "Glute Bridge", sets: 3, reps: "12", restSeconds: 60 },
    { name: "Jumping Jacks", sets: 3, reps: "30 sec", restSeconds: 30 },
  ],
};

describe("period days", () => {
  it("is a period day for the first 3 days, with the log on", () => {
    assert.ok(periodDayOf(at("2025-03-10"), log));
    assert.ok(periodDayOf(at("2025-03-12"), log));
    assert.equal(periodDayOf(at("2025-03-13"), log), null);
    assert.equal(periodDayOf(at("2025-03-09"), log), null);
    assert.equal(periodDayOf(at("2025-03-10"), { ...log, enabled: false }), null);
    assert.equal(periodDayOf(at("2025-03-10"), { ...log, offersLighterWorkouts: false }), null);
    assert.equal(periodDayOf(at("2025-03-10"), { enabled: true, periods: [] }), null);
    assert.equal(periodDayOf(at("2025-03-10"), log, { sex: "male" }), null);
    assert.equal(periodDayOf(at("2025-03-10"), log, { sex: "female", menopauseStage: "menopause" }), null);
    assert.ok(periodDayOf(at("2025-03-10"), log, { sex: "female", menopauseStage: "perimenopause" }));
  });

  it("makes the session lighter and drops jumping", () => {
    const gentle = gentlerSession(day, { flow: "medium" });
    assert.equal(gentle.name, "Lower (lighter)");
    assert.deepEqual(gentle.exercises.map((e) => [e.name, e.sets]), [[squat, 2], ["Glute Bridge", 2]]);
  });

  it("cuts more with a heavy flow or cramps", () => {
    const rough = gentlerSession({ ...day, exercises: [{ name: "Glute Bridge", sets: 5, reps: "12", restSeconds: 60 }] }, { symptoms: ["cramps"] });
    assert.equal(rough.exercises[0].sets, 3);
    const one = gentlerSession({ ...day, exercises: [{ name: "Glute Bridge", sets: 1, reps: "12", restSeconds: 60 }] }, { flow: "heavy" });
    assert.equal(one.exercises[0].sets, 1);
  });
});

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { WeeklyReport } from "./weeklyReport";
import { targetChangeNote, weeklyOneThing } from "./weeklyInsight";

const report = (patch: Partial<WeeklyReport> = {}): WeeklyReport => ({
  start: 0,
  end: 7,
  daysElapsed: 7,
  daysLogged: 6,
  avgCalories: 1800,
  avgProtein: 95,
  targetCalories: 1800,
  targetProtein: 100,
  daysOnCalories: 5,
  daysOnProtein: 5,
  workoutDays: 3,
  previousDaysLogged: 6,
  ...patch,
});
const ctx = { mealsPerDay: 3, mealRemindersOn: true, plannedWorkoutDays: 3 };

describe("weeklyOneThing", () => {
  it("says nothing early in the week", () => {
    assert.equal(weeklyOneThing(report({ daysElapsed: 2 }), ctx), null);
  });

  it("asks for more logging first, with reminders when they are off", () => {
    const insight = weeklyOneThing(report({ daysLogged: 2, avgProtein: 40 }), { ...ctx, mealRemindersOn: false });
    assert.equal(insight?.kind, "log_more");
    assert.deepEqual(insight.action?.action, { kind: "meal_reminders" });
    assert.equal(weeklyOneThing(report({ daysLogged: 2 }), ctx)?.action, undefined);
  });

  it("offers a protein snack as one more meal a day", () => {
    const insight = weeklyOneThing(report({ avgProtein: 70 }), ctx);
    assert.equal(insight?.kind, "protein");
    assert.deepEqual(insight.action?.action, { kind: "add_snack", mealsPerDay: 4 });
    assert.equal(weeklyOneThing(report({ avgProtein: 70 }), { ...ctx, mealsPerDay: 5 })?.action, undefined);
  });

  it("flags calories over and well under", () => {
    assert.equal(weeklyOneThing(report({ avgCalories: 2100 }), ctx)?.kind, "calories_over");
    assert.equal(weeklyOneThing(report({ avgCalories: 1300 }), ctx)?.kind, "calories_under");
    assert.equal(weeklyOneThing(report({ avgCalories: 1550 }), ctx)?.kind, "keep_going");
  });

  it("suggests a short session when training fell behind", () => {
    const insight = weeklyOneThing(report({ workoutDays: 1 }), { ...ctx, plannedWorkoutDays: 4 });
    assert.deepEqual(insight?.action?.action, { kind: "short_workout" });
    assert.equal(weeklyOneThing(report({ workoutDays: 0 }), { ...ctx, plannedWorkoutDays: undefined })?.kind, "keep_going");
  });
});

describe("targetChangeNote", () => {
  const week = { start: 100, end: 200 };
  it("explains a cut after a stall", () => {
    const note = targetChangeNote([{ at: 10, kcal: 1900 }, { at: 150, kcal: 1800 }], week, { goal: "lose", weightChangeKg: 0 });
    assert.ok(note);
    assert.equal(note.fromKcal, 1900);
    assert.equal(note.toKcal, 1800);
    assert.match(note.text, /from 1,900 to 1,800 kcal\. Your weight held steady/);
  });

  it("returns null without a change in the week", () => {
    assert.equal(targetChangeNote([{ at: 10, kcal: 1900 }], week, { goal: "lose" }), null);
    assert.equal(targetChangeNote([], week, {}), null);
    assert.equal(targetChangeNote([{ at: 10, kcal: 1900 }, { at: 150, kcal: 1905 }], week, {}), null);
  });

  it("explains an increase when gaining stalls", () => {
    assert.match(targetChangeNote([{ at: 10, kcal: 2500 }, { at: 120, kcal: 2650 }], week, { goal: "gain" })?.text ?? "", /added to it/);
  });
});

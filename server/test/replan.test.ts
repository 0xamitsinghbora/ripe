import assert from "node:assert/strict";
import { test } from "node:test";
import { updateFromLook, updateFromTape, wouldTapeHelp } from "../src/nutrition/replan";
import type { Profile, ProfileData } from "../../shared/domain";
import buildNutritionInputs from "../../shared/nutrition/buildNutritionInputs";
import computeNutritionTargets from "../../shared/nutrition/computeNutritionTargets";

const now = new Date(2026, 5, 30).getTime();

const base: ProfileData = {
  measurementSystem: "metric",
  sex: "male",
  birthDate: new Date(1996, 0, 1).getTime(),
  activityLevel: "moderately_active",
  resistanceTrainingExperience: "beginner",
  height: 1.78,
  weight: 84,
  goal: "gain",
  targetWeight: 90,
  targetBodyFat: 15,
  goalBodyFat: 15,
  goalExtraMuscle: 1.4,
  weightChangeRate: 0.2,
  stepsDone: 1,
  asksLook: true,
  phases: [{ plan: "gain", goal: "gain", targetWeight: 90, weeklyRateKg: 0.2, weeks: 30 }],
};

const profileOf = (data: ProfileData): Profile => ({
  data,
  targets: computeNutritionTargets(buildNutritionInputs(data)),
  hasCompletedOnboarding: true,
});
const look = (key: "lean" | "fit" | "average" | "obese", data = base) =>
  updateFromLook(profileOf(data), { ...data, look: { key, weight: data.weight } }, now);

void test("a picture with too much fat adds a little more fat loss first", () => {
  const u = look("obese");
  assert.equal(u.notice?.kind, "extended");
  assert.equal(u.data.goal, "lose");
  assert.deepEqual(u.data.phases?.map((p) => p.plan), ["lose", "gain"]);
  const [cut, gain] = u.data.phases;
  assert.ok(cut.targetWeight >= 84 * 0.95 - 0.1 && cut.targetWeight <= 83);
  assert.ok(Math.abs(gain.targetWeight - (90 + cut.targetWeight - 84)) < 0.11);
  assert.equal(u.data.asksLook, undefined);
});

void test("a picture as planned changes nothing but the question", () => {
  const u = look("lean");
  assert.equal(u.data.asksLook, undefined);
  assert.equal(u.data.goal, "gain");
  assert.equal(u.data.phases?.length, 1);
});

void test("a reached goal reopens when the picture says not yet", () => {
  const done: ProfileData = { ...base, goal: "maintain", phases: [], goalReachedAt: now - 1 };
  const u = look("obese", done);
  assert.equal(u.data.goalReachedAt, undefined);
  assert.equal(u.data.goal, "lose");
  assert.equal(u.data.targetWeight, u.data.phases?.[0].targetWeight);
});

void test("extensions end, spare under-18s, and never go underweight", () => {
  assert.equal(look("obese", { ...base, extensions: 2 }).data.goal, "gain");
  const teen = { ...base, birthDate: new Date(2010, 0, 1).getTime() };
  assert.equal(look("obese", teen).data.goal, "gain");
  const light = { ...base, weight: 59.5, targetBodyFat: 5 };
  const target = look("obese", light).data.phases?.[0].targetWeight ?? 0;
  assert.ok(target / 1.78 ** 2 >= 18.5);
});

const lifter: ProfileData = {
  ...base,
  height: 1.8,
  weight: 88,
  resistanceTrainingExperience: "advanced",
  goal: "lose",
  targetWeight: 84.3,
  targetBodyFat: 12.5,
  goalBodyFat: 12.5,
  goalExtraMuscle: 1.6,
  weightChangeRate: 0.5,
  stepsDone: undefined,
  asksLook: undefined,
  phases: [{ plan: "lose", goal: "lose", targetWeight: 84.3, weeklyRateKg: 0.5, weeks: 9 }],
};

void test("a tape that shows the goal is already there ends the cut", () => {
  const u = updateFromTape(
    profileOf(lifter),
    { ...lifter, neck: 41, waist: 82, hip: 98, tapeWeight: 88 },
    now,
  );
  assert.equal(u.data.goal, "maintain");
  assert.equal(u.notice?.kind, "goal");
});

void test("a tape that shows more fat lowers the goal weight", () => {
  const u = updateFromTape(
    profileOf(lifter),
    { ...lifter, neck: 38, waist: 98, hip: 104, tapeWeight: 88 },
    now,
  );
  assert.equal(u.data.goal, "lose");
  assert.ok((u.data.phases?.[0].targetWeight ?? 99) < 84);
});

void test("a tape doesn't turn staying as you are into a diet", () => {
  const stay: ProfileData = { ...lifter, goal: "maintain", weightChangeRate: 0, phases: [] };
  const u = updateFromTape(
    profileOf(stay),
    { ...stay, neck: 38, waist: 98, hip: 104, tapeWeight: 88 },
    now,
  );
  assert.equal(u.data.goal, "maintain");
});

void test("a tape is suggested only when the picture and the formula disagree", () => {
  const heavy = { ...base, weight: 95, asksLook: undefined };
  assert.equal(wouldTapeHelp({ ...heavy, look: { key: "obese", weight: 95 } }), false);
  assert.equal(wouldTapeHelp({ ...heavy, look: { key: "lean", weight: 95 } }), true);
  assert.equal(wouldTapeHelp({ ...heavy, look: { key: "lean", weight: 95 }, waist: 90 }), false);
  assert.equal(wouldTapeHelp(heavy), false);
});

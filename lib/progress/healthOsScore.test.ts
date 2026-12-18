import assert from "node:assert/strict";
import { test } from "node:test";
import { computeHealthOsSummary, getHomeGreeting, wholeDaysSince } from "./healthOsScore";

void test("computeHealthOsSummary returns zero activity on an empty day", () => {
  const res = computeHealthOsSummary({
    calories: 0,
    targetCalories: 2000,
    protein: 0,
    targetProtein: 140,
    qualityScore: 0,
    waterMl: 0,
    targetWaterMl: 2500,
    trainedOnDay: false,
    workoutActive: false,
    hasWorkoutPlan: false,
    waterDisplayText: "0 / 2.5 L",
  });

  assert.equal(res.hasActivity, false);
  assert.equal(res.score, 0);
  assert.deepEqual(
    res.pillars.map((p) => [p.key, p.score]),
    [
      ["diet", 0],
      ["workout", 0],
      ["recovery", 0],
      ["hydration", 0],
    ],
  );
});

void test("computeHealthOsSummary scores all four pillars accurately with activity", () => {
  const res = computeHealthOsSummary({
    calories: 2000,
    targetCalories: 2000,
    protein: 140,
    targetProtein: 140,
    qualityScore: 100,
    waterMl: 2500,
    targetWaterMl: 2500,
    trainedOnDay: true,
    workoutActive: false,
    hasWorkoutPlan: true,
    daysSinceLastWorkout: 0,
    daysSinceWeighIn: 3,
    waterDisplayText: "2.5 / 2.5 L",
  });

  assert.equal(res.hasActivity, true);
  assert.equal(res.pillars[0].score, 100);
  assert.equal(res.pillars[1].score, 100);
  assert.equal(res.pillars[2].score, 78);
  assert.equal(res.pillars[3].score, 100);
  assert.equal(res.score, 95);
});

void test("wholeDaysSince handles undefined and future timestamps safely", () => {
  assert.equal(wholeDaysSince(undefined, 10_000), undefined);
  assert.equal(wholeDaysSince(20_000, 10_000), 0);
  assert.equal(wholeDaysSince(0, 2 * 86_400_000 + 5_000), 2);
});

void test("getHomeGreeting adapts to status and time of day", () => {
  const morning = getHomeGreeting({
    isToday: true,
    hour: 9,
    hasFood: false,
    overCalories: false,
    trainedToday: false,
    waterMl: 0,
    pastDateLabel: "Mon, Dec 14",
    pastHighlightWord: "Dec 14",
  });
  assert.equal(morning.highlight, "fresh");
  assert.equal(morning.tone, "accent");

  const strong = getHomeGreeting({
    isToday: true,
    hour: 18,
    hasFood: true,
    overCalories: false,
    trainedToday: true,
    waterMl: 1500,
    pastDateLabel: "Mon, Dec 14",
    pastHighlightWord: "Dec 14",
  });
  assert.equal(strong.highlight, "Strong");
  assert.equal(strong.tone, "workout");

  const past = getHomeGreeting({
    isToday: false,
    hour: 12,
    hasFood: false,
    overCalories: false,
    trainedToday: false,
    waterMl: 0,
    pastDateLabel: "Mon, Dec 14",
    pastHighlightWord: "Dec 14",
  });
  assert.equal(past.text, "Mon, Dec 14");
  assert.equal(past.highlight, "Dec 14");
});

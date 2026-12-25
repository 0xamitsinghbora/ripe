import assert from "node:assert/strict";
import { test } from "node:test";
import type { Profile, ProfileData } from "@/shared/domain";
import { DAY_MS } from "@/shared/math";
import { bodySummary, changeSummary, goalSummary, monthLabel, profileSubtitle, shortMonthLabel } from "./profileSummary";

const now = new Date(2026, 11, 18, 12).getTime();
const started = now - 17 * DAY_MS;
const data = {
  sex: "female",
  weight: 77,
  goal: "lose",
  weightChangeRate: 0.5,
  targetWeight: 68,
  measurementSystem: "metric",
  pace: "standard",
  phaseStartedAt: started,
  phases: [{ plan: "cut", goal: "lose", targetWeight: 68, weeklyRateKg: 0.5, weeks: 18 }],
} as unknown as ProfileData;
const profile = (patch: Partial<ProfileData> = {}): Profile => ({
  targets: { calories: 2100, protein: 110, carbs: 240, fat: 70 },
  hasCompletedOnboarding: true,
  targetHistory: [{ at: started, kcal: 2100 }],
  data: { ...data, ...patch },
});

void test("the subtitle for losing, gaining and keeping", () => {
  assert.equal(profileSubtitle(profile(), now), "Losing 0.5 kg a week · day 18");
  assert.equal(profileSubtitle(profile({ goal: "gain", weightChangeRate: 0.25 }), now), "Gaining 0.3 kg a week · day 18");
  assert.equal(profileSubtitle(profile({ goal: "maintain", weightChangeRate: 0 }), now), "Keeping your weight · day 18");
  assert.equal(profileSubtitle(profile({ goalReachedAt: now }), now), "Keeping your weight · day 18");
  assert.equal(profileSubtitle(profile({ measurementSystem: "imperial" }), now), "Losing 1.1 lbs a week · day 18");
});

void test("days count from the plan, not from its latest phase", () => {
  assert.equal(profileSubtitle(profile({ phaseStartedAt: now - DAY_MS }), now), "Losing 0.5 kg a week · day 18");
  assert.equal(profileSubtitle({ ...profile(), data: undefined }, now), "Set up your plan to see your targets");
});

void test("the goal says the weight, the month and the pace", () => {
  assert.equal(goalSummary(data, now), "68 kg by April 2027 · steady pace");
  assert.equal(goalSummary({ ...data, phases: undefined }, now), "68 kg · steady pace");
  assert.equal(goalSummary({ ...data, goal: "maintain", maintainAroundKg: 70 }, now), "Keep 70 kg");
  assert.equal(monthLabel(new Date(2026, 5, 1).getTime(), now), "June");
  assert.equal(shortMonthLabel(new Date(2026, 5, 1).getTime(), now), "Jun");
  assert.equal(shortMonthLabel(new Date(2027, 7, 23).getTime(), now), "Aug 2027");
});

void test("body and progress rows", () => {
  assert.equal(bodySummary({ ...data, waist: 83 }, 76.6), "76.6 kg · waist 83 cm");
  assert.equal(bodySummary({ ...data, trouser: { size: 34, weight: 77 } }, 76.6), "76.6 kg · waist 86 cm (est.)");
  assert.equal(bodySummary({ ...data, sex: "male", trouser: { size: 34, weight: 77 } }, 76.6), "76.6 kg · waist 86 cm (jeans)");
  assert.equal(bodySummary({ ...data, waist: 83, trouser: { size: 34, weight: 77 } }, 76.6), "76.6 kg · waist 83 cm");
  assert.equal(bodySummary(data, undefined), "77 kg");
  const first = { at: new Date(2026, 11, 1).getTime(), kg: 80.4 };
  assert.equal(changeSummary(first, 77, "metric"), "−3.4 kg since 1 Dec");
  assert.equal(changeSummary(first, 80.42, "metric"), "No change since 1 Dec");
  assert.equal(changeSummary(undefined, 77, "metric"), "Log another weigh-in to start the line");
});

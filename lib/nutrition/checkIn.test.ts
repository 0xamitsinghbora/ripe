import assert from "node:assert/strict";
import { test } from "node:test";
import assessBody from "@/lib/body/assessBody";
import type { Profile, ProfileData } from "@/lib/db/types";
import { simulateWeeks } from "./bodyProjection";
import buildNutritionInputs from "./buildNutritionInputs";
import { getPlanUpdate, getTrendWeight, measureEnergyFactor, needsWeighIn } from "./checkIn";
import computeNutritionTargets, { computeEnergy } from "./computeNutritionTargets";

const DAY = 24 * 60 * 60 * 1000;
const now = new Date(2026, 5, 30, 9).getTime();
const day = (ago: number) => new Date(now - ago * DAY).setHours(0, 0, 0, 0);

const cutPhase = {
  plan: "lose",
  goal: "lose",
  targetWeight: 84,
  weeklyRateKg: 0.5,
  weeks: 22,
} as const;

const base: ProfileData = {
  measurementSystem: "metric",
  sex: "male",
  birthDate: new Date(1996, 0, 1).getTime(),
  activityLevel: "moderately_active",
  resistanceTrainingExperience: "beginner",
  height: 1.78,
  weight: 95,
  goal: "lose",
  targetWeight: 84,
  weightChangeRate: 0.5,
  phaseStartedAt: now - 60 * DAY,
  // A plan already running on weigh-ins; calibration has its own tests.
  weighedAt: now - 50 * DAY,
  phases: [
    cutPhase,
    { plan: "gain", goal: "gain", targetWeight: 90, weeklyRateKg: 0.2, weeks: 30 },
  ],
};

const profileOf = (data: ProfileData, more: Partial<Profile> = {}): Profile => ({
  data,
  targets: computeNutritionTargets(buildNutritionInputs(data)),
  hasCompletedOnboarding: true,
  ...more,
});

/** Daily weigh-ins ending today, changing by a fixed amount, with some wobble. */
const weights = (endKg: number, perDay: number, count = 28) =>
  Array.from({ length: count }, (_, i) => ({
    at: now - i * DAY,
    kg: endKg - perDay * i + (i % 2 ? 0.2 : -0.2),
  }));
const eating = (kcal: number, count = 30) =>
  Array.from({ length: count }, (_, i) => ({ day: day(i), kcal }));

const maintenance = (kg: number) =>
  computeEnergy(buildNutritionInputs({ ...base, weight: kg })).maintenance;

void test("trend weight averages the week and drops typos", () => {
  const w = [90, 90.4, 89.8, 9, 90.2].map((kg, i) => ({ at: now - i * DAY, kg }));
  assert.ok(Math.abs((getTrendWeight(w, now) ?? 0) - 90.1) < 0.1);
  assert.equal(getTrendWeight([{ at: now - 20 * DAY, kg: 90 }], now), undefined);
});

void test("steady weight at the predicted intake measures as predicted", () => {
  const factor = measureEnergyFactor({
    data: base,
    weighIns: weights(95, 0),
    intake: eating(maintenance(95)),
    targetHistory: [],
    now,
  });
  assert.ok(factor !== undefined && Math.abs(factor - 1) < 0.03, String(factor));
});

void test("a higher burn raises the factor one small step at a time", () => {
  const params = { data: base, weighIns: weights(93, -0.06), intake: eating(maintenance(94)), targetHistory: [], now };
  const first = measureEnergyFactor(params);
  assert.ok(first !== undefined && Math.abs(first - 1.04) < 0.001, String(first));
  let value = 1;
  for (let i = 0; i < 10; i++) {
    const energyFactor = { value, activityLevel: base.activityLevel };
    value = measureEnergyFactor({ ...params, data: { ...base, energyFactor } }) ?? value;
  }
  assert.ok(value > 1.08 && value <= 1.2, String(value));
});

void test("thin records measure nothing", () => {
  const ok = { data: base, weighIns: weights(95, 0), intake: eating(2900), targetHistory: [], now };
  assert.notEqual(measureEnergyFactor(ok), undefined);
  assert.equal(measureEnergyFactor({ ...ok, weighIns: weights(95, 0, 10) }), undefined);
  assert.equal(measureEnergyFactor({ ...ok, intake: [] }), undefined);
  assert.equal(
    measureEnergyFactor({ ...ok, data: { ...base, phaseStartedAt: now - 15 * DAY } }),
    undefined,
  );
});

/**
 * A person lives with the app for a while: each week the target may move, and
 * they eat it as they do. Returns the last weeks' loss (kg/week) and targets.
 */
function live(params: {
  weeks: number;
  burnFactor?: number;
  /** Eaten but not logged, per day, by week. */
  unlogged: (week: number) => number;
  logs: boolean;
}) {
  const start = now;
  const data: ProfileData = {
    ...base,
    weight: 110,
    phaseStartedAt: start,
    phases: [{ ...cutPhase, targetWeight: 70, weeks: 80 }],
  };
  const targets = computeNutritionTargets(buildNutritionInputs(data));
  let profile: Profile = {
    data,
    targets,
    hasCompletedOnboarding: true,
    planUpdatedAt: start,
    targetHistory: [{ at: start, kcal: targets.calories }],
  };
  let kg = 110;
  const weighIns: { at: number; kg: number }[] = [];
  const intake: { day: number; kcal: number }[] = [];
  const weekly: { kg: number; target: number }[] = [];
  for (let d = 0; d < params.weeks * 7; d++) {
    const at = start + d * DAY;
    const logged = profile.targets.calories;
    weighIns.push({ at, kg: kg + (d % 2 ? 0.2 : -0.2) });
    if (params.logs) intake.push({ day: new Date(at).setHours(0, 0, 0, 0), kcal: logged });
    const burn =
      computeEnergy(buildNutritionInputs({ ...base, weight: kg })).maintenance *
      (params.burnFactor ?? 1);
    kg += (logged + params.unlogged(Math.floor(d / 7)) - burn) / 7700;
    if (d % 7 === 6) weekly.push({ kg, target: logged });
    const u = getPlanUpdate({ profile, weighIns, intake, now: at });
    if (u) {
      profile = {
        ...profile,
        data: u.data,
        targets: u.targets,
        planUpdatedAt: at,
        targetHistory: [...(profile.targetHistory ?? []), { at, kcal: u.targets.calories }],
      };
    }
  }
  const last = weekly.length - 1;
  return {
    rate: (weekly[last - 6].kg - weekly[last].kg) / 6,
    target: weekly[last].target,
    floor: 1600,
  };
}

void test("someone who under-logs is still brought to the planned pace", () => {
  const { rate } = live({ weeks: 26, logs: true, unlogged: () => 300 });
  assert.ok(rate > 0.38 && rate < 0.65, String(rate));
});

void test("so is someone who logs nothing and overeats", () => {
  const { rate } = live({ weeks: 26, logs: false, unlogged: () => 300 });
  assert.ok(rate > 0.38 && rate < 0.65, String(rate));
});

void test("a slow or a fast burner settles at the planned pace", () => {
  for (const burnFactor of [0.9, 1.1]) {
    const { rate } = live({ weeks: 26, logs: true, burnFactor, unlogged: () => 0 });
    assert.ok(rate > 0.38 && rate < 0.65, `${burnFactor}: ${rate}`);
  }
});

void test("someone who starts logging honestly gets the calories back", () => {
  const { rate } = live({ weeks: 40, logs: true, unlogged: (w) => (w < 20 ? 300 : 0) });
  assert.ok(rate > 0.38 && rate < 0.65, String(rate));
});

void test("even a hopeless record never goes under the floor", () => {
  const { target, floor } = live({ weeks: 40, logs: false, unlogged: () => 1500 });
  assert.ok(target >= floor, String(target));
});

void test("the measured burn is dropped when activity changes", () => {
  const factor = { value: 0.9, activityLevel: "moderately_active" } as const;
  const same = computeEnergy(buildNutritionInputs({ ...base, energyFactor: factor }));
  assert.ok(Math.abs(same.maintenance - maintenance(95) * 0.9) < 1);
  const active = { ...base, activityLevel: "very_active" } as const;
  assert.equal(
    computeEnergy(buildNutritionInputs({ ...active, energyFactor: factor })).maintenance,
    computeEnergy(buildNutritionInputs(active)).maintenance,
  );
});

/** The plan's own timeline from today's weight, as onboarding would set it. */
const retimed = (data: ProfileData): ProfileData => {
  const [phase, ...rest] = data.phases ?? [];
  const weeks = simulateWeeks(buildNutritionInputs(data), phase.targetWeight);
  return { ...data, phases: [{ ...phase, weeks }, ...rest] };
};

const update = (data: ProfileData, weighIns = weights(95, 0), more: Partial<Profile> = {}) =>
  getPlanUpdate({ profile: profileOf(data, more), weighIns, intake: [], now });

void test("weight loss refreshes the targets by itself", () => {
  const u = update(base, weights(90, -0.05));
  assert.equal(u?.notice.kind, "update");
  assert.ok(u.notice.weight < 91 && u.data.goal === "lose");
});

void test("no news or too few readings, no update", () => {
  // On schedule: just started, still at the starting weight.
  const onSchedule = retimed({ ...base, phaseStartedAt: now - 3 * DAY });
  assert.equal(update(onSchedule, weights(95, 0, 3)), undefined);
  assert.equal(update(base, []), undefined);
  assert.equal(update(base, weights(90, 0, 2)), undefined);
});

void test("updates come at most weekly, and an applied one doesn't repeat", () => {
  assert.equal(update(base, weights(90, 0), { planUpdatedAt: now - 2 * DAY }), undefined);
  const u = update(base, weights(84, 0));
  assert.ok(u);
  assert.equal(update(u.data, weights(84, 0), { planUpdatedAt: now, targets: u.targets }), undefined);
});

void test("phases follow each other, then the goal is reached and the plan rests", () => {
  const first = update(base, weights(84, 0), { planUpdatedAt: now - DAY });
  assert.equal(first?.notice.kind, "phase");
  assert.equal(first.data.goal, "gain");
  assert.ok(first.targets.calories > profileOf(base).targets.calories);

  const second = update({ ...first.data, phaseStartedAt: now - 200 * DAY }, weights(90.3, 0));
  assert.equal(second?.notice.kind, "goal");
  assert.equal(second.data.goal, "maintain");
  const done = { ...second.data, phaseStartedAt: now - 200 * DAY };
  assert.equal(update(done, weights(86, 0)), undefined);
  assert.equal(needsWeighIn({ profile: profileOf(done), weighIns: [], now }), false);
});

void test("arriving ahead of the timeline takes more readings", () => {
  const three = weights(84, 0, 3);
  assert.notEqual(update(base, three)?.notice.kind, "phase");
  assert.equal(update(base, weights(84, 0, 6))?.notice.kind, "phase");
  const onTime = { ...base, phaseStartedAt: now - 20 * 7 * DAY };
  assert.equal(update(onTime, three)?.notice.kind, "phase");
});

void test("a late plan keeps going until the readings get there", () => {
  const late = { ...base, phaseStartedAt: now - 60 * 7 * DAY };
  assert.notEqual(update(late, weights(88, 0))?.notice.kind, "phase");
});

void test("losing too far stops the cut", () => {
  const thin = { ...base, weight: 60, phases: [{ ...cutPhase, targetWeight: 50 }] };
  const u = update(thin, weights(58, 0));
  assert.equal(u?.notice.kind, "stopped");
  assert.equal(u.data.goal, "maintain");
});

void test("a recomp phase lasts its weeks", () => {
  const recomp = (weeks: number): ProfileData => ({
    ...base,
    goal: "maintain",
    weightChangeRate: 0,
    phases: [{ plan: "recomp", goal: "maintain", targetWeight: 95, weeklyRateKg: 0, weeks }],
  });
  assert.equal(update(recomp(20), weights(95, 0, 7)), undefined);
  assert.equal(update(recomp(8), weights(95, 0, 7))?.notice.kind, "goal");
});

void test("weigh-ins are asked for only when there are too few", () => {
  const profile = profileOf(base);
  assert.equal(needsWeighIn({ profile, weighIns: [], now }), true);
  assert.equal(needsWeighIn({ profile, weighIns: weights(95, 0, 1), now }), false);
  const earlier = weights(95, 0, 5).filter((w) => w.at < now - DAY / 2);
  assert.equal(needsWeighIn({ profile, weighIns: earlier, now }), false);
  const snoozed = profileOf(base, { weighInAskedAt: now - DAY });
  assert.equal(needsWeighIn({ profile: snoozed, weighIns: [], now }), false);
});

void test("weigh-ins from before the plan don't count", () => {
  const data = { ...base, phaseStartedAt: now - 2 * DAY };
  const old = weights(60, 0).filter((w) => w.at < data.phaseStartedAt);
  assert.equal(getPlanUpdate({ profile: profileOf(data), weighIns: old, intake: [], now }), undefined);
});

void test("an old tape measurement follows the weight lost since", () => {
  const taped = { ...base, neck: 40, waist: 100, hip: 105, tapeWeight: 95 };
  const before = assessBody(taped).bodyFat;
  const after = assessBody({ ...taped, weight: 85 }).bodyFat;
  assert.ok(after < before - 4 && after > 10, `${before} -> ${after}`);
});

/** Just signed up with a remembered weight of 95 kg; the goal body is kept. */
const fresh: ProfileData = {
  ...base,
  weighedAt: undefined,
  phaseStartedAt: now - 5 * DAY,
  goalBodyFat: 15,
  goalExtraMuscle: 0.15,
};

void test("the first weigh-ins replace the remembered weight at once", () => {
  assert.equal(update(fresh, weights(99, 0, 2)), undefined);
  const u = update(fresh, weights(99, 0, 4), { planUpdatedAt: now - DAY });
  assert.ok(u);
  assert.equal(u.notice.calibrated, true);
  assert.equal(u.data.weighedAt, now);
  assert.equal(u.data.weight, 99);
  // Same goal body, planned from the real start, which is heavier.
  assert.equal(u.data.goalBodyFat, 15);
  assert.ok((u.data.phases?.[0].targetWeight ?? 0) > 0);
  assert.equal(u.data.phaseStartedAt, fresh.phaseStartedAt);
  // Calibrated once: the next week is a routine update.
  assert.equal(update(u.data, weights(99, 0, 4), { planUpdatedAt: now, targets: u.targets }), undefined);
});

void test("losing faster than planned moves the goal date sooner", () => {
  const u = update(base, weights(88, 0, 7));
  assert.ok(u);
  assert.equal(u.notice.kind, "update");
  const { fromArrival, toArrival } = u.notice;
  assert.ok(fromArrival !== undefined && toArrival !== undefined);
  assert.ok(fromArrival - toArrival >= 3 * 7 * DAY, `${(fromArrival - toArrival) / DAY} days`);
});

void test("losing slower than planned moves the goal date later", () => {
  const u = update(base, weights(94, 0, 7));
  assert.ok(u);
  const { fromArrival, toArrival } = u.notice;
  assert.ok(fromArrival !== undefined && toArrival !== undefined && toArrival > fromArrival);
});

import assert from "node:assert/strict";
import { test } from "node:test";
import assessBody from "../../shared/body/assessBody";
import type { Profile, ProfileData } from "../../shared/domain";
import { simulateWeeks } from "../../shared/nutrition/bodyProjection";
import buildNutritionInputs from "../../shared/nutrition/buildNutritionInputs";
import { getAdaptationStepUpdate } from "../src/nutrition/adaptation";
import { buildWeeklyCheckInSummary, countReadings, evaluateAdaptiveTdee, formatCheckInFallbackNarrative, getAdaptiveHold, getInsufficientCheckInSummary, getPlanUpdate, getTrendWeight, needsWeighIn, TREND_SMOOTHING } from "../src/nutrition/checkIn";
import { computeCalorieTargetWithMeta } from "../../shared/nutrition/computeCalorieTarget";
import computeNutritionTargets, { computeEnergy } from "../../shared/nutrition/computeNutritionTargets";

function measureEnergyFactor(params: Parameters<typeof evaluateAdaptiveTdee>[0]): number | undefined {
  const res = evaluateAdaptiveTdee(params);
  return res.status === "calibrated" ? res.energyFactor : undefined;
}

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

void test("trend weight is smoothed: one heavy day barely moves it, a long gap starts it again", () => {
  const steady = weights(90, 0, 20);
  const salty = [{ at: now, kg: 91.5 }, ...steady.slice(1)];
  const shift = (getTrendWeight(salty, now) ?? 0) - (getTrendWeight(steady, now) ?? 0);
  assert.ok(shift > 0 && shift < 0.3, String(shift));
  // Skipped days don't freeze it: a steady loss with gaps still trends down.
  const gappy = weights(88, 0.1, 28).filter((_, i) => i % 3 === 0);
  assert.ok((getTrendWeight(gappy, now) ?? 0) < 89.5);
  // Back after two months away: today's weight, not the old one.
  const back = [{ at: now, kg: 82 }, { at: now - DAY, kg: 82.2 }, ...weights(90, 0, 10).map((w) => ({ ...w, at: w.at - 60 * DAY }))];
  assert.ok(Math.abs((getTrendWeight(back, now) ?? 0) - 82.1) < 0.2);
});

void test("the burn glides: a day's update moves at most a seventh of +-150 kcal/week", () => {
  const params = { data: base, weighIns: weights(93, -0.06), intake: eating(maintenance(94)), targetHistory: [], now };
  const daily = measureEnergyFactor({ ...params, lastUpdate: now - DAY });
  assert.ok(daily !== undefined && daily > 1 && daily <= 1.01, String(daily));
});

void test("days marked incomplete are left out instead of read as eating less", () => {
  // Steady weight; every fourth day (~25%, leaving 75% >= 70%) only part was logged.
  const intake = eating(maintenance(95)).map((d, i) => (i % 4 === 1 ? { ...d, kcal: maintenance(95) * 0.6 } : d));
  const params = { data: base, weighIns: weights(95, 0), targetHistory: [], now };
  const unmarked = measureEnergyFactor({ ...params, intake }) ?? 0;
  const marked = measureEnergyFactor({ ...params, intake: intake.map((d, i) => (i % 4 === 1 ? { ...d, incomplete: true } : d)) }) ?? 0;
  assert.ok(unmarked < 0.985, String(unmarked));
  assert.ok(Math.abs(marked - 1) < 0.02, String(marked));
});

void test("logging a meal today never changes today's burn", () => {
  const params = { data: base, weighIns: weights(93, -0.06), targetHistory: [], now };
  const before = measureEnergyFactor({ ...params, intake: eating(maintenance(94)) });
  const today = [{ day: day(0), kcal: 5000 }, ...eating(maintenance(94)).slice(1)];
  assert.equal(measureEnergyFactor({ ...params, intake: today }), before);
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

void test("a higher burn raises the factor one damped +-150 kcal/wk step at a time", () => {
  const params = { data: base, weighIns: weights(93, -0.06), intake: eating(maintenance(94)), targetHistory: [], now };
  const first = measureEnergyFactor(params);
  assert.ok(first !== undefined && first > 1.02 && first <= 1.06, String(first));
  let value = 1;
  for (let i = 0; i < 10; i++) {
    const energyFactor = { value, activityLevel: base.activityLevel };
    value = measureEnergyFactor({ ...params, data: { ...base, energyFactor } }) ?? value;
  }
  assert.ok(value > 1.08 && value <= 1.25, String(value));
});

void test("thin or < 70% logged records return insufficient_data and measure nothing", () => {
  const ok = { data: base, weighIns: weights(95, 0), intake: eating(2900), targetHistory: [], now };
  assert.notEqual(measureEnergyFactor(ok), undefined);
  assert.equal(measureEnergyFactor({ ...ok, weighIns: weights(95, 0, 10) }), undefined);
  assert.equal(measureEnergyFactor({ ...ok, intake: [] }), undefined);
  assert.equal(
    evaluateAdaptiveTdee({ ...ok, intake: eating(2900, 30).slice(0, 5) }).reason,
    "low_log_coverage",
  );
  assert.equal(
    evaluateAdaptiveTdee({ ...ok, data: { ...base, phaseStartedAt: now - 10 * DAY } }).reason,
    "cold_start",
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

void test("with < 70% logs, adaptive TDEE holds steady instead of guessing", () => {
  const evalEmpty = evaluateAdaptiveTdee({
    data: base,
    weighIns: weights(95, 0),
    intake: [],
    now,
  });
  assert.equal(evalEmpty.status, "insufficient_data");
  assert.equal(evalEmpty.reason, "low_log_coverage");
  assert.equal(evalEmpty.deltaTdee, 0);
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

void test("a new weigh-in applies an update at once, and an applied one doesn't repeat", () => {
  // Weighed this morning, a few hours after the last update.
  assert.ok(update(base, weights(90, 0), { planUpdatedAt: now - DAY / 4 }));
  // No weigh-in since the last update: nothing, however long ago it was.
  const older = weights(90, 0).map((w) => ({ ...w, at: w.at - DAY / 2 }));
  assert.equal(update(base, older, { planUpdatedAt: now - DAY / 4 }), undefined);
  const u = update(base, weights(84, 0));
  assert.ok(u);
  assert.equal(update(u.data, weights(84, 0), { planUpdatedAt: now, targets: u.targets }), undefined);
});

void test("two weigh-ins on one day can each update the plan", () => {
  const morning = now - 6 * 60 * 60 * 1000;
  const early = weights(90, 0).map((w) => ({ ...w, at: w.at - 6 * 60 * 60 * 1000 }));
  const first = getPlanUpdate({ profile: profileOf(base, { planUpdatedAt: morning - DAY }), weighIns: early, intake: [], now: morning });
  assert.ok(first);
  const later = [...early, { at: now, kg: 87 }];
  const second = getPlanUpdate({
    // Targets far enough from the new ones to be worth an update; the gate is what's tested.
    profile: profileOf(first.data, { planUpdatedAt: morning, targets: { ...first.targets, calories: first.targets.calories + 100 } }),
    weighIns: later,
    intake: [],
    now,
  });
  assert.ok(second);
  // The same weigh-ins without the new one: the gate holds.
  assert.equal(
    getPlanUpdate({
      profile: profileOf(first.data, { planUpdatedAt: morning, targets: { ...first.targets, calories: first.targets.calories + 100 } }),
      weighIns: early,
      intake: [],
      now,
    }),
    undefined,
  );
});

void test("with the period log on, a weigh-in on a water day waits", () => {
  const profile = profileOf(base, { planUpdatedAt: now - DAY / 4 });
  // Weighed this morning, the day before a period: likely water, not fat.
  const waterToday = (at: number) => now - at < DAY;
  assert.equal(getPlanUpdate({ profile, weighIns: weights(90, 0), intake: [], now, isWaterDay: waterToday }), undefined);
  // Without the log the same weigh-in updates the plan.
  assert.ok(getPlanUpdate({ profile, weighIns: weights(90, 0), intake: [], now }));
  // A later, ordinary day moves it again.
  assert.ok(getPlanUpdate({ profile, weighIns: weights(90, 0), intake: [], now, isWaterDay: () => false }));
});

void test("with the period log on, the burn needs three weeks of weigh-ins", () => {
  const record = { data: base, intake: eating(maintenance(95)), targetHistory: [], now };
  const twoWeeks = weights(95, -0.1, 17);
  assert.notEqual(measureEnergyFactor({ ...record, weighIns: twoWeeks }), undefined);
  assert.equal(measureEnergyFactor({ ...record, weighIns: twoWeeks, minSpanDays: 21 }), undefined);
  assert.notEqual(measureEnergyFactor({ ...record, weighIns: weights(95, -0.1, 23), minSpanDays: 21 }), undefined);
});

void test("a meal log with no new weigh-in never updates the plan", () => {
  const profile = profileOf(base, { planUpdatedAt: now - DAY / 4 });
  const older = weights(90, 0).map((w) => ({ ...w, at: w.at - DAY / 2 }));
  for (const intake of [[], eating(maintenance(90)), [{ day: day(0), kcal: 5000 }]]) {
    assert.equal(getPlanUpdate({ profile, weighIns: older, intake, now }), undefined);
  }
});

void test("many updates in a day add up to no more burn drift than one", () => {
  const params = { data: base, weighIns: weights(93, -0.06), intake: eating(maintenance(94)), targetHistory: [], now };
  const quarter = measureEnergyFactor({ ...params, lastUpdate: now - DAY / 4 });
  assert.ok(quarter !== undefined && Math.abs(quarter - (1 + 0.04 / 28)) < 0.001, String(quarter));
});

void test("phases follow each other, then the goal is reached and the plan rests", () => {
  const first = update(base, weights(84, 0), { planUpdatedAt: now - DAY });
  assert.equal(first?.notice.kind, "phase");
  assert.equal(first.data.goal, "gain");
  assert.ok(first.targets.calories > profileOf(base).targets.calories);

  const second = update({ ...first.data, phaseStartedAt: now - 200 * DAY }, weights(90.3, 0));
  assert.equal(second?.notice.kind, "goal");
  assert.equal(second.data.goal, "maintain");
  // Maintenance keeps around the weight the goal was reached at.
  assert.equal(second.data.maintainAroundKg, second.notice.weight);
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

/** Just signed up with a remembered weight of 95 kg; holds during Days 1-13, calibrates Day 14+. */
const fresh: ProfileData = {
  ...base,
  weighedAt: undefined,
  phaseStartedAt: now - 5 * DAY,
  goalBodyFat: 15,
  goalExtraMuscle: 0.15,
};

void test("cold-start holds Days 1-13, then first weigh-ins calibrate Day 14+", () => {
  // Days 1-13 cold-start guard ignores Week 1 water fluctuations.
  assert.equal(update(fresh, weights(99, 0, 4), { planUpdatedAt: now - DAY }), undefined);

  const postColdStart = { ...fresh, phaseStartedAt: now - 14 * DAY };
  assert.equal(update(postColdStart, weights(99, 0, 2)), undefined);
  const u = update(postColdStart, weights(99, 0, 4), { planUpdatedAt: now - DAY });
  assert.ok(u);
  assert.equal(u.notice.calibrated, true);
  assert.equal(u.data.weighedAt, now);
  assert.ok(Math.abs(u.data.weight - 99) <= 0.2, String(u.data.weight));
  // Same goal body, planned from the real start, which is heavier.
  assert.equal(u.data.goalBodyFat, 15);
  assert.ok((u.data.phases?.[0].targetWeight ?? 0) > 0);
  assert.equal(u.data.phaseStartedAt, postColdStart.phaseStartedAt);
  // Calibrated once: the next week is a routine update.
  assert.equal(update(u.data, weights(99, 0, 4), { planUpdatedAt: now, targets: u.targets }), undefined);
});

void test("EMA alpha=0.12, Section 5 summary contract & floor suggestion", () => {
  assert.equal(TREND_SMOOTHING, 0.12);
  const evaluation = evaluateAdaptiveTdee({
    data: base,
    weighIns: weights(93, -0.05),
    intake: eating(maintenance(94)),
    now,
  });
  assert.equal(evaluation.status, "calibrated");
  const targets = computeNutritionTargets(buildNutritionInputs(base));
  const summary = buildWeeklyCheckInSummary({ evaluation, data: base, targets, hitCalorieFloor: true });
  assert.equal(summary.status, "calibrated");
  assert.equal(summary.new_daily_targets.kcal, targets.calories);
  assert.equal(summary.at_calorie_floor, true);
  const enNarrative = formatCheckInFallbackNarrative(summary);
  assert.ok(enNarrative.includes(String(summary.new_daily_targets.kcal)));
  assert.ok(enNarrative.includes(String(summary.new_tdee)));

  const floorCheck = computeCalorieTargetWithMeta({
    goal: "lose",
    weightChangeRate: 1.0,
    maintenanceCalories: 1700,
    sex: "female",
    bmr: 1350,
    age: 30,
  });
  assert.equal(floorCheck.calories, 1350);
  assert.equal(floorCheck.hitCalorieFloor, true);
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

void test("Adaptive TDEE aligns 06:00 AM waking days for 04:15 PM weigh-ins & 02:30 AM dinners", () => {
  const ROLLOVER = 6 * 60;
  const shiftAnchor = new Date(2026, 6, 1, 16, 15, 0, 0).getTime();
  const shiftEvalNow = shiftAnchor + 14 * DAY;
  const shiftProfile: ProfileData = {
    ...base,
    dayRolloverMinutes: ROLLOVER,
    phaseStartedAt: shiftAnchor - 20 * DAY,
  };

  // Same waking day: 16:15 weigh-in + 02:30 AM next-morning follow-up count as 1 unique reading day, not 2.
  const sameWakingDayWeighIns = [
    { at: shiftAnchor, kg: 82 },
    { at: new Date(2026, 6, 2, 2, 30, 0, 0).getTime(), kg: 82.1 },
  ];
  assert.equal(countReadings(sameWakingDayWeighIns, shiftAnchor + DAY, ROLLOVER), 1);
  assert.equal(
    needsWeighIn({
      profile: profileOf(shiftProfile),
      weighIns: [{ at: shiftAnchor, kg: 82 }],
      now: new Date(2026, 6, 2, 3, 0, 0, 0).getTime(),
    }),
    false,
  );

  // 14 consecutive waking days of 4:15 PM weigh-ins + 2:30 AM dinners grouped under waking day midnights.
  const dailyWeighIns = Array.from({ length: 15 }, (_, d) => ({
    at: shiftAnchor + d * DAY,
    kg: 82 - d * 0.05,
  }));
  const formula = maintenance(81.65);
  const wakingIntake = Array.from({ length: 14 }, (_, d) => {
    const dinner0230 = shiftAnchor + d * DAY + 10 * 3_600_000 + 15 * 60_000;
    const midnightKey = new Date(dinner0230 - ROLLOVER * 60_000).setHours(0, 0, 0, 0);
    return { day: midnightKey, kcal: formula };
  });

  assert.ok(getTrendWeight(dailyWeighIns, shiftEvalNow, ROLLOVER) !== undefined);
  const measured = measureEnergyFactor({
    data: shiftProfile,
    weighIns: dailyWeighIns,
    intake: wakingIntake,
    targetHistory: [],
    now: shiftEvalNow,
    rolloverMinutes: ROLLOVER,
  });
  assert.ok(measured !== undefined && measured > 1.0, `Expected upward burn calibration, got ${measured}`);
});

void test("high weight variance auto-selects 21-day window & weekly insufficient_data notice surfaces", () => {
  // High day-to-day water/sodium fluctuations (~ +-1.1 kg) across 21+ days trigger N=21 automatically.
  const noisyWeighIns = Array.from({ length: 24 }, (_, i) => ({
    at: now - i * DAY,
    kg: 80 + (i % 2 === 0 ? 1.1 : -1.1),
  }));
  const evalHighVar = evaluateAdaptiveTdee({
    data: { ...base, weight: 80, phaseStartedAt: now - 30 * DAY },
    weighIns: noisyWeighIns,
    intake: eating(maintenance(80), 25),
    now,
  });
  assert.equal(evalHighVar.status, "calibrated");

  // With only 15 days of high-variance data, gracefully falls back to 14 days instead of failing.
  const shortHighVar = evaluateAdaptiveTdee({
    data: { ...base, weight: 80, phaseStartedAt: now - 30 * DAY },
    weighIns: noisyWeighIns.slice(0, 16),
    intake: eating(maintenance(80), 25),
    now,
  });
  assert.equal(shortHighVar.status, "calibrated");

  // Weekly insufficient_data check-in surfaces when >= 7 days elapsed since last update with < 70% logs.
  const sparseIntake = eating(maintenance(90), 5);
  const notice = getInsufficientCheckInSummary({
    profile: profileOf(base, { planUpdatedAt: now - 8 * DAY, weighInAskedAt: now - 3 * DAY }),
    weighIns: weights(90, 0, 16),
    intake: sparseIntake,
    now,
  });
  assert.ok(notice);
  assert.equal(notice.status, "insufficient_data");
  assert.equal(notice.reason, "low_log_coverage");
});

test("getAdaptationStepUpdate advances targets on Week 2+ and respects custom macroSplit", () => {
  const start = now;
  const w1Data: ProfileData = {
    ...base,
    phaseStartedAt: start,
    adaptationStartedAt: start,
    resistanceTrainingExperience: "none",
  };
  const w1Targets = computeNutritionTargets(buildNutritionInputs(w1Data, start));
  const profile: Profile = {
    data: w1Data,
    targets: w1Targets,
    hasCompletedOnboarding: true,
  };

  assert.equal(getAdaptationStepUpdate({ profile, now: start + 2 * DAY }), undefined);

  // Logging higher protein on Days 1-2 must not jump Week 1 targets on Day 3 (ISSUE-0084).
  const dayMeals = [1, 2].map((d) => ({
    status: "done" as const,
    createdAt: start + d * DAY,
    totalMacros: { calories: 2050, protein: 115, carbs: 250, fat: 55 },
  }));
  assert.equal(getAdaptationStepUpdate({ profile, meals: dayMeals, now: start + 3 * DAY }), undefined);

  const w2Step = getAdaptationStepUpdate({ profile, now: start + 7 * DAY });
  assert.ok(w2Step !== undefined);
  assert.equal(w2Step.week, 2);
  assert.ok(w2Step.targets.protein > w1Targets.protein);

  const customProfile: Profile = { ...profile, macroSplit: { protein: 30, fat: 25 } };
  assert.equal(getAdaptationStepUpdate({ profile: customProfile, now: start + 7 * DAY }), undefined);
});

void test("Day 14 linear fat loss reads true rate without EMA startup lag (ISSUE-0082)", () => {
  const start = now - 14 * DAY;
  const arjun: ProfileData = {
    ...base,
    height: 1.65,
    weight: 82,
    targetWeight: 71,
    weightChangeRate: 0.5,
    phaseStartedAt: start,
    weighedAt: start + 2 * DAY,
  };
  const m = computeEnergy(buildNutritionInputs(arjun)).maintenance;
  const dailyLossKg = 0.5 / 7;
  const dailyIntakeKcal = Math.round(m - dailyLossKg * 7700);
  const weighIns = Array.from({ length: 15 }, (_, i) => ({
    at: start + i * DAY,
    kg: Math.round((82 - i * dailyLossKg) * 100) / 100,
  }));
  const intake = Array.from({ length: 14 }, (_, i) => ({
    day: day(14 - i),
    kcal: dailyIntakeKcal,
  }));
  const ev = evaluateAdaptiveTdee({ data: arjun, weighIns, intake, now });
  assert.equal(ev.status, "calibrated");
  assert.ok(ev.weeklyRateKg !== undefined && Math.abs(ev.weeklyRateKg - -0.5) < 0.08, String(ev.weeklyRateKg));
  assert.ok(Math.abs(ev.deltaTdee) <= 25, `expected ~0 kcal delta, got ${ev.deltaTdee}`);
});

void test("getAdaptiveHold reports cold_start and masked cycle needs_more_span daysLeft (ISSUE-0082)", () => {
  const start = now - 21 * DAY;
  const pcos: ProfileData = {
    ...base,
    sex: "female",
    height: 1.52,
    weight: 62,
    targetWeight: 52,
    lifestyleConditions: ["pcos"],
    phaseStartedAt: start,
    weighedAt: start + 2 * DAY,
  };
  // Cold start on day 10 of 21.
  const coldHold = getAdaptiveHold({
    profile: profileOf({ ...pcos, phaseStartedAt: now - 10 * DAY }),
    weighIns: weights(62, 0, 10),
    now,
  });
  assert.ok(coldHold);
  assert.equal(coldHold.reason, "cold_start");
  assert.equal(coldHold.daysLeft, 11);

  // Day 21 with water days on Days 0-1 and 19-21 leaves only 16 dry days (< 21).
  const waterDays = new Set([0, 1, 19, 20, 21].map((d) => start + d * DAY));
  const weighIns = Array.from({ length: 22 }, (_, d) => ({
    at: start + d * DAY,
    kg: waterDays.has(start + d * DAY) ? 63.3 : 62 - d * 0.05,
  }));
  const hold = getAdaptiveHold({
    profile: profileOf(pcos),
    weighIns,
    now,
    isWaterDay: (at) => waterDays.has(at),
  });
  assert.ok(hold);
  assert.equal(hold.reason, "needs_more_span");
  assert.ok((hold.daysLeft ?? 0) > 0, JSON.stringify(hold));

  // Even when no weigh-in hits a water day, active cycle masking enforces 21-day span (ISSUE-0090).
  const activeNoHits = getAdaptiveHold({
    profile: profileOf({ ...base, sex: "female", phaseStartedAt: now - 16 * DAY, weighedAt: now - 14 * DAY }),
    weighIns: weights(62, 0, 17),
    now,
    isWaterDay: () => false,
  });
  assert.ok(activeNoHits);
  assert.equal(activeNoHits.reason, "needs_more_span");
  assert.equal(activeNoHits.daysLeft, 5);
});

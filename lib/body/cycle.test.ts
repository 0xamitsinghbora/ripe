import assert from "node:assert/strict";
import { test } from "node:test";
import { dailyNutrientTargets } from "@/shared/plans/nutrients";
import {
  canLogPeriod,
  cycleCalendarMonth,
  cycleConcern,
  cycleHeadline,
  cycleLength,
  cyclePhase,
  cycleSubPhase,
  cycleTargetAdjustment,
  cycleTargetAdjustmentForDay,
  cycleValue,
  cycleWaterNote,
  dayKeyOf,
  fertileWindow,
  isWaterDay,
  nextPeriodStart,
  ovulationDate,
  withPeriod,
  withoutPeriod,
} from "./cycle";

const at = (y: number, m: number, d: number) => new Date(y, m - 1, d, 8).getTime();
const periods = [{ start: "2026-09-01" }, { start: "2026-09-30" }, { start: "2026-10-30" }, { start: "2026-11-29" }];

void test("the usual cycle is the median of believable gaps", () => {
  assert.equal(cycleLength(periods), 30);
  assert.equal(cycleLength([]), 28);
  assert.equal(cycleLength([{ start: "2026-11-01" }]), 28);
  assert.equal(cycleLength([{ start: "2026-11-01" }], undefined, 34), 34);
  assert.equal(cycleLength(periods, undefined, 34), 30);
  // A 60-day gap is a missed log, not a cycle.
  assert.equal(cycleLength([{ start: "2026-08-01" }, { start: "2026-09-30" }, { start: "2026-10-28" }]), 28);
  assert.equal(dayKeyOf(nextPeriodStart(periods) ?? new Date(0)), "2026-12-29");
});

void test("water days run from five days before a period to its second day, the next one included", () => {
  assert.equal(isWaterDay(at(2026, 11, 24), periods), true);
  assert.equal(isWaterDay(at(2026, 12, 1), periods), true);
  assert.equal(isWaterDay(at(2026, 12, 2), periods), false);
  assert.equal(isWaterDay(at(2026, 11, 15), periods), false);
  // The expected 29 December period.
  assert.equal(isWaterDay(at(2026, 12, 25), periods), true);
  assert.equal(isWaterDay(at(2026, 12, 20), periods), false);
  assert.equal(isWaterDay(at(2026, 12, 25), []), false);
});

void test("logging the same day replaces it; entries stay in order and can be removed", () => {
  const log = withPeriod({ enabled: true, periods }, { start: "2026-10-30", flow: "heavy" });
  assert.equal(log.periods.length, 4);
  assert.equal(log.periods[2].flow, "heavy");
  const earlier = withPeriod(log, { start: "2026-08-03" });
  assert.equal(earlier.periods[0].start, "2026-08-03");
  assert.equal(withoutPeriod(earlier, "2026-08-03").periods.length, 4);
});

void test("irregular or stopped cycles are worth a gynaecologist's look", () => {
  const now = at(2026, 12, 8);
  // Regular 29–30 day cycles: nothing to say.
  assert.equal(cycleConcern(periods, now), undefined);
  // Too few cycles to judge.
  assert.equal(cycleConcern([{ start: "2026-11-01" }, { start: "2026-11-19" }], now), undefined);
  // A 19-day cycle among them.
  assert.equal(
    cycleConcern([{ start: "2026-09-01" }, { start: "2026-09-30" }, { start: "2026-10-19" }, { start: "2026-11-18" }], now),
    "irregular",
  );
  // All in range but 25 to 37 days apart.
  assert.equal(
    cycleConcern([{ start: "2026-08-10" }, { start: "2026-09-04" }, { start: "2026-10-11" }, { start: "2026-11-15" }], now),
    "irregular",
  );
  // Nothing logged for three months.
  assert.equal(cycleConcern([{ start: "2026-09-01" }], now), "absent");
  assert.equal(cycleConcern([], now), undefined);
});

void test("perimenopause allows 45-90d intervals and signals menopause at 12 months; menopause turns off predictions", () => {
  const now = at(2026, 12, 8);
  const periPeriods = [
    { start: "2026-05-01" },
    { start: "2026-07-05" }, // 65 days
    { start: "2026-09-23" }, // 80 days
    { start: "2026-11-12" }, // 50 days
  ];
  assert.equal(cycleLength(periPeriods, "perimenopause"), 65);
  assert.equal(cycleConcern(periPeriods, now, "perimenopause"), undefined);
  assert.equal(cycleConcern([{ start: "2025-11-01" }], now, "perimenopause"), "menopause_year");

  assert.equal(nextPeriodStart(periPeriods, "menopause"), undefined);
  assert.equal(isWaterDay(at(2026, 11, 12), periPeriods, "menopause"), false);
  assert.equal(cycleConcern([{ start: "2026-11-12" }], now, "menopause"), "postmenopausal");
  assert.equal(cycleConcern([], now, "menopause"), undefined);
});

void test("where today is in the cycle", () => {
  // Usual cycle 30 days, last start 29 Nov.
  const phase = cyclePhase(periods, at(2026, 12, 24));
  assert.deepEqual(phase, { day: 26, length: 30, daysLeft: 5 });
  assert.equal(cycleHeadline({ day: 26, length: 30, daysLeft: 5 }), "Period likely in 5 days");
  assert.deepEqual(cyclePhase(periods, at(2026, 11, 29)), { day: 1, length: 30, daysLeft: 30 });
  assert.equal(cyclePhase([], at(2026, 12, 24)), undefined);
  assert.equal(cyclePhase(periods, at(2026, 12, 24), "menopause"), undefined);
  // A forgotten log says nothing about today.
  assert.equal(cyclePhase(periods, at(2027, 4, 1)), undefined);
  // Single logged period honors user-entered usualCycleDays fallback (ISSUE-0065).
  const onePeriod = [{ start: "2026-12-22" }];
  assert.deepEqual(cyclePhase(onePeriod, at(2027, 1, 16), undefined, 35), { day: 26, length: 35, daysLeft: 10 });
  assert.equal(dayKeyOf(nextPeriodStart(onePeriod, undefined, 35) ?? new Date(0)), "2027-01-26");
  assert.equal(isWaterDay(at(2027, 1, 16), onePeriod, undefined, 35), false);
  assert.equal(isWaterDay(at(2027, 1, 21), onePeriod, undefined, 35), true);
});

void test("the headline around the expected day", () => {
  const say = (day: number, daysLeft: number) => cycleHeadline({ day, length: 30, daysLeft });
  assert.equal(say(3, 28), "Your period");
  assert.equal(say(30, 1), "Period likely tomorrow");
  assert.equal(say(31, 0), "Period likely today");
  assert.equal(say(32, -1), "1 day later than usual");
  assert.equal(say(35, -4), "4 days later than usual");
});

void test("the water note only on days the scale may read high", () => {
  const note = (day: number, daysLeft: number) => cycleWaterNote({ day, length: 30, daysLeft }, "kg");
  assert.match(note(26, 5) ?? "", /rises 1 to 2 kg/);
  assert.match(cycleWaterNote({ day: 26, length: 30, daysLeft: 5 }, "lbs") ?? "", /rises 2 to 4 lbs/);
  assert.match(note(2, 29) ?? "", /goes in the next few days/);
  assert.equal(note(14, 17), undefined);
  assert.equal(note(40, -9), undefined);
});

void test("the settings row says the day, or that it's off", () => {
  const log = { enabled: true, periods };
  assert.equal(cycleValue(log, at(2026, 12, 22)), "Day 24");
  assert.equal(cycleValue({ enabled: true, periods: [] }, at(2026, 12, 22)), "On");
  assert.equal(cycleValue({ ...log, enabled: false }, at(2026, 12, 22)), "Off");
  assert.equal(cycleValue(log, at(2026, 12, 22), "menopause"), "Menopause");
  assert.equal(canLogPeriod({ sex: "female" }), true);
  assert.equal(canLogPeriod({ sex: "female", menopauseStage: "perimenopause" }), true);
  assert.equal(canLogPeriod({ sex: "female", menopauseStage: "menopause" }), false);
  assert.equal(canLogPeriod({ sex: "male" }), false);
  assert.equal(canLogPeriod(undefined), false);
});

void test("cycle sub-phases and dynamic daily target adjustments (ISSUE-0093)", () => {
  // 28-day cycle: menstrual 1-5, follicular 6-12, ovulation 13-15, luteal 16-28
  assert.equal(cycleSubPhase({ day: 1, length: 28, daysLeft: 28 }), "menstrual");
  assert.equal(cycleSubPhase({ day: 5, length: 28, daysLeft: 24 }), "menstrual");
  assert.equal(cycleSubPhase({ day: 8, length: 28, daysLeft: 21 }), "follicular");
  assert.equal(cycleSubPhase({ day: 14, length: 28, daysLeft: 15 }), "ovulation");
  assert.equal(cycleSubPhase({ day: 22, length: 28, daysLeft: 7 }), "luteal");

  const menstrual = cycleTargetAdjustment({ day: 2, length: 28, daysLeft: 27 }, { sex: "female" });
  assert.deepEqual(menstrual, {
    subPhase: "menstrual",
    kcalDelta: 0,
    carbsDeltaG: 0,
    fatDeltaG: 0,
    proteinDeltaG: 0,
    waterMlDelta: 200,
    ironMgDelta: 3,
  });

  const luteal = cycleTargetAdjustment({ day: 24, length: 28, daysLeft: 5 }, { sex: "female" });
  assert.deepEqual(luteal, {
    subPhase: "luteal",
    kcalDelta: 100,
    carbsDeltaG: 15,
    fatDeltaG: 4,
    proteinDeltaG: 0,
    waterMlDelta: 250,
    ironMgDelta: 0,
  });

  // Disabled, male, menopause, pregnant/breastfeeding return undefined.
  assert.equal(cycleTargetAdjustment({ day: 2, length: 28, daysLeft: 27 }, { sex: "male" }), undefined);
  assert.equal(cycleTargetAdjustment({ day: 2, length: 28, daysLeft: 27 }, { sex: "female", menopauseStage: "menopause" }), undefined);
  assert.equal(cycleTargetAdjustment({ day: 2, length: 28, daysLeft: 27 }, { sex: "female", maternity: "pregnant" }), undefined);
  assert.equal(cycleTargetAdjustmentForDay({ enabled: true, adjustTargetsByPhase: false, periods }, at(2026, 11, 30), { sex: "female" }), undefined);

  // Iron RDA increases by +3 mg during menstrual phase while staying below UL (45 mg).
  const baseIron = dailyNutrientTargets({ sex: "female", kcal: 1800 }).iron?.min;
  const menstrualIron = dailyNutrientTargets({ sex: "female", kcal: 1800, cycleSubPhase: "menstrual" }).iron?.min;
  assert.equal(baseIron, 29);
  assert.equal(menstrualIron, 32);
  assert.equal(dailyNutrientTargets({ sex: "female", kcal: 1800, menopauseStage: "menopause", cycleSubPhase: "menstrual" }).iron?.min, 19);
});

void test("ovulation prediction, fertile window, and multi-cycle calendar (ISSUE-0094)", () => {
  // 30-day usual cycle, last period 2026-11-29 -> next 2026-12-29 -> ovulation 2026-12-15
  const ov = ovulationDate(periods);
  assert.equal(ov && dayKeyOf(ov), "2026-12-15");

  const window = fertileWindow(periods);
  assert.equal(window && dayKeyOf(window.start), "2026-12-10");
  assert.equal(window && dayKeyOf(window.ovulation), "2026-12-15");
  assert.equal(window && dayKeyOf(window.end), "2026-12-16");

  // Calendar grid for December 2026 (Monday-first: starts 2026-11-30) marks logged period, fertile window, ovulation, and predicted next period.
  const dec = cycleCalendarMonth(2026, 11, { periods }, at(2026, 12, 15));
  assert.equal(dec.length % 7, 0);
  const byKey = new Map(dec.map((d) => [d.dateKey, d]));
  assert.equal(byKey.get("2026-11-30")?.kind, "logged_period");
  assert.equal(byKey.get("2026-12-03")?.kind, "logged_period");
  assert.equal(byKey.get("2026-12-10")?.kind, "fertile");
  assert.equal(byKey.get("2026-12-15")?.kind, "ovulation");
  assert.equal(byKey.get("2026-12-15")?.isToday, true);
  assert.equal(byKey.get("2026-12-16")?.kind, "fertile");
  assert.equal(byKey.get("2026-12-29")?.kind, "predicted_period");

  // Multi-cycle lookahead projects future cycles (Jan 2027).
  const jan = cycleCalendarMonth(2027, 0, { periods }, at(2026, 12, 15));
  const janByKey = new Map(jan.map((d) => [d.dateKey, d]));
  assert.equal(janByKey.get("2027-01-14")?.kind, "ovulation");
  assert.equal(janByKey.get("2027-01-28")?.kind, "predicted_period");

  // Menopause hides predictions & ovulation.
  assert.equal(ovulationDate(periods, "menopause"), undefined);
  assert.equal(fertileWindow(periods, "menopause"), undefined);
  const menoDec = cycleCalendarMonth(2026, 11, { periods }, at(2026, 12, 15), "menopause");
  assert.equal(menoDec.some((d) => d.kind === "ovulation" || d.kind === "fertile" || d.kind === "predicted_period"), false);
  // Logged bleeding remains visible for postmenopausal safety.
  assert.equal(menoDec.find((d) => d.dateKey === "2026-11-30")?.kind, "logged_period");
});

import assert from "node:assert/strict";
import { test } from "node:test";
import {
  cycleConcern,
  cycleLength,
  dayKeyOf,
  isWaterDay,
  nextPeriodStart,
  readCycleLog,
  withPeriod,
  withoutPeriod,
  EMPTY_CYCLE_LOG,
} from "./cycle";

const at = (y: number, m: number, d: number) => new Date(y, m - 1, d, 8).getTime();
const periods = [{ start: "2026-09-01" }, { start: "2026-09-30" }, { start: "2026-10-30" }, { start: "2026-11-29" }];

void test("the usual cycle is the median of believable gaps (ISS-031)", () => {
  assert.equal(cycleLength(periods), 30);
  assert.equal(cycleLength([]), 28);
  assert.equal(cycleLength([{ start: "2026-11-01" }]), 28);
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

void test("a damaged saved log reads as empty or loses only its bad entries", () => {
  assert.deepEqual(readCycleLog(undefined), EMPTY_CYCLE_LOG);
  assert.deepEqual(readCycleLog("{oops"), EMPTY_CYCLE_LOG);
  assert.deepEqual(readCycleLog(JSON.stringify({ enabled: true, periods: [{ start: "2026-11-29" }, { start: 5 }, { start: "soon" }] })), {
    enabled: true,
    periods: [{ start: "2026-11-29" }],
  });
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

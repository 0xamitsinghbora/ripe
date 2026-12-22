import assert from "node:assert/strict";
import { test } from "node:test";
import { addPlanTime, getPlanTimeRange, upcomingMonths, weightOnDate } from "@/shared/nutrition/planTime";

test("arrival dates are whole calendar months from now, like the written range", () => {
  const now = new Date(2026, 11, 6).getTime();
  const { low, high, unit } = getPlanTimeRange(40, 3, true);
  assert.equal(unit, "months");
  const early = new Date(addPlanTime(now, low, unit));
  const late = new Date(addPlanTime(now, high, unit));
  const monthsFrom = (d: Date) => (d.getFullYear() - 2026) * 12 + d.getMonth() - 11;
  assert.equal(monthsFrom(early), low);
  assert.equal(monthsFrom(late), high);
});

test("adding a month to 31 January lands at the end of February", () => {
  const d = new Date(addPlanTime(new Date(2027, 0, 31).getTime(), 1, "months"));
  assert.equal(d.getMonth(), 1);
  assert.equal(d.getDate(), 28);
});

test("short plans stay in weeks", () => {
  assert.equal(getPlanTimeRange(6).unit, "weeks");
});

test("weight on a date walks the phases at their pace", () => {
  const week = 7 * 24 * 60 * 60 * 1000;
  const data = {
    weight: 80,
    phases: [
      { plan: "lose" as const, goal: "lose" as const, targetWeight: 70, weeklyRateKg: 0.5, weeks: 20 },
      { plan: "gain" as const, goal: "gain" as const, targetWeight: 72, weeklyRateKg: 0.2, weeks: 10 },
    ],
  };
  assert.equal(weightOnDate(data, 0, 10 * week), 75);
  assert.equal(weightOnDate(data, 0, 25 * week), 71);
  assert.equal(weightOnDate(data, 0, 100 * week), 72);
  assert.equal(weightOnDate(data, 0, -week), 80);
  assert.equal(weightOnDate({ weight: 80, phases: [{ ...data.phases[0], weeks: undefined }] }, 0, week), undefined);
});

void test("the big-day wheel starts this month, never in the past", () => {
  const now = new Date(2026, 11, 7, 15).getTime();
  const months = upcomingMonths(now);
  assert.equal(months[0], new Date(2026, 11, 8).getTime());
  assert.equal(months[1], new Date(2027, 0, 1).getTime());
  assert.ok(months.every((m) => m > now));
});

void test("on a month's last day the wheel doesn't repeat next month", () => {
  const months = upcomingMonths(new Date(2026, 11, 31, 10).getTime());
  assert.equal(months[0], new Date(2027, 0, 1).getTime());
  assert.equal(new Set(months).size, months.length);
});

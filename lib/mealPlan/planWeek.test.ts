import assert from "node:assert/strict";
import { test } from "node:test";
import type { DietPlan } from "@/shared/plans";
import { fiberNote, planCostNote, planWeek } from "./planWeek";

const day = (calories: number, protein: number) => ({
  day: "x",
  meals: [],
  totalCalories: calories,
  totalMacros: { protein, carbs: 200, fat: 50 },
});

test("planWeek: one bar per weekday and the average day", () => {
  const plan = { days: [2000, 1850, 1850, 1850, 1850, 1850, 2750].map((kcal) => day(kcal, kcal / 20)) } as unknown as DietPlan;
  const week = planWeek(plan, () => 28.6);
  assert.equal(week.fiber, 29);
  assert.deepEqual(week.days.map((d) => d.value), [2000, 1850, 1850, 1850, 1850, 1850, 2750]);
  assert.equal(week.days[6].name, "Saturday");
  assert.deepEqual(week.macros, { protein: 100, carbs: 200, fat: 50 });
});

test("planWeek: a one-day plan repeats through the week", () => {
  const week = planWeek({ days: [day(1900, 90)] }, () => 0);
  assert.equal(week.days.length, 7);
  assert.equal(week.days[3].value, 1900);
});

test("fiberNote", () => {
  assert.equal(fiberNote(29, 25), "29 g a day, good");
  assert.equal(fiberNote(18, 25.4), "18 g a day, goal 25 g");
  assert.equal(fiberNote(18, undefined), "18 g a day");
});

test("planCostNote", () => {
  assert.equal(planCostNote("~₹7,500 / mo"), "About ₹7,500 a month");
  assert.equal(planCostNote("₹2,000 a week"), "₹2,000 a week");
  assert.equal(planCostNote(undefined), undefined);
});

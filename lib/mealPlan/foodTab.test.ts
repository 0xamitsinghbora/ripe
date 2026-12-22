import assert from "node:assert/strict";
import { test } from "node:test";
import type { DietPlan, DietPlanMeal } from "@/shared/plans";
import { makingSteps, namesLine, nextPrepCard, planDayBreakdown, planMealMeta, weekDates } from "./foodTab";

const thursday = new Date(2026, 11, 17, 15);

test("weekDates: the week today is in, from either first day", () => {
  const monday = weekDates(thursday, 1).map((d) => d.getDate());
  assert.deepEqual(monday, [14, 15, 16, 17, 18, 19, 20]);
  const sunday = weekDates(new Date(2026, 11, 20), 0).map((d) => d.getDate());
  assert.deepEqual(sunday, [20, 21, 22, 23, 24, 25, 26]);
});

test("namesLine", () => {
  assert.equal(namesLine([]), "");
  assert.equal(namesLine(["Poha"]), "Poha");
  assert.equal(namesLine(["Dal", "Poha", "Idli", "Upma"]), "Dal · Poha · 2 more");
});

const planWith = (weekday: number, foods: string[]) => {
  const meal = {
    name: "Lunch",
    mealType: "lunch",
    totalCalories: 400,
    foods: foods.map((name) => ({ name, grams: 100, macros: { protein: 1, carbs: 1, fat: 1 } })),
  } as unknown as DietPlanMeal;
  const days = Array.from({ length: 7 }, (_, i) => ({ meals: i === weekday ? [meal] : [], totalCalories: 0, totalMacros: { protein: 0, carbs: 0, fat: 0 } }));
  return { days } as unknown as DietPlan;
};

test("nextPrepCard: tonight, a later evening, or nothing", () => {
  assert.deepEqual(nextPrepCard(planWith(5, ["Rajma Masala (Red Kidney Beans)"]), thursday), {
    title: "Prep tonight",
    detail: "Soak Rajma Masala for lunch",
  });
  assert.equal(nextPrepCard(planWith(0, ["Rajma Masala (Red Kidney Beans)"]), thursday).title, "Prep on Saturday");
  assert.deepEqual(nextPrepCard(planWith(5, ["Banana"]), thursday), { title: "Prep ahead", detail: "Nothing to soak this week" });
});

test("makingSteps: only what applies", () => {
  assert.deepEqual(makingSteps({ calories: 2100, mealsPerDay: 4, meatDays: 4 }), [
    "Matching 2,100 kcal a day",
    "Picking 28 meals you'll like",
    "Keeping 4 days for meat, fish or eggs",
    "Building one shopping list",
    "Planning what to prep ahead",
  ]);
  assert.equal(makingSteps({ calories: 1800 }).length, 4);
});

test("planMealMeta", () => {
  assert.equal(planMealMeta("Lunch", { totalCalories: 1445 }, "15 min"), "Lunch · 1,445\u00a0kcal · 15\u00a0min");
  assert.equal(planMealMeta("Lunch", { totalCalories: 445 }), "Lunch · 445\u00a0kcal");
});

test("planDayBreakdown", () => {
  assert.equal(
    planDayBreakdown({ loggedKcal: 922, leftKcal: 1159, totalKcal: 2081, targetKcal: 2081 }),
    "922 logged · 1,159 left in plan · Target 2,081 kcal",
  );
  assert.equal(
    planDayBreakdown({ loggedKcal: 0, leftKcal: 2081, totalKcal: 2081, targetKcal: 2081 }),
    "Planned · Target 2,081 kcal",
  );
  assert.equal(
    planDayBreakdown({ loggedKcal: 0, leftKcal: 1500, totalKcal: 1500, targetKcal: 2081, hasSkipped: true }),
    "1,500 left in plan · Target 2,081 kcal",
  );
  assert.equal(
    planDayBreakdown({ loggedKcal: 0, leftKcal: 2081, totalKcal: 2081, targetKcal: 2081, isBeforeStart: true }),
    "Before plan started",
  );
});

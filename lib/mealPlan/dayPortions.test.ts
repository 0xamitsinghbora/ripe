import assert from "node:assert/strict";
import test from "node:test";
import type { DietPlan, DietPlanMeal, PlanDayLog } from "@/shared/plans";
import { planMealStatus, planTargets, portionOf, todayPortions } from "./dayPortions";

const today = new Date(2026, 11, 20, 14, 0);
// 2,000 kcal: 150 g protein, 200 g carbs, 600 kcal of fat.
const targets = { calories: 2000, protein: 150, carbs: 200, fat: 600 / 9 };
const meal = (id: string): DietPlanMeal => ({
  id,
  name: id,
  mealType: "dinner",
  foods: [{ name: "Dal", grams: 100, calories: 500, macros: { protein: 25, carbs: 100, fat: 0 } }],
  totalCalories: 500,
  totalMacros: { protein: 25, carbs: 100, fat: 0 },
}) as unknown as DietPlanMeal;
const meals = ["a", "b", "c", "d"].map(meal);
const logged = (id: string, calories: number, at = today, status: "done" | "deleted" = "done") => ({
  id,
  status,
  createdAt: at.getTime(),
  totalMacros: { calories, protein: 0, carbs: 0, fat: 0 },
});
const run = (log: PlanDayLog, eaten: ReturnType<typeof logged>[]) =>
  todayPortions({ meals, log, logged: eaten, targets, today });

test("todayPortions: nothing logged leaves the plan as made", () => {
  assert.deepEqual(run({}, []), { meals, scale: 1 });
});

test("todayPortions: something extra makes every open meal smaller", () => {
  const { meals: sized, scale } = run({}, [logged("x", 500)]);
  assert.equal(scale, 0.75);
  assert.deepEqual(sized.map((m) => m.totalCalories), [375, 375, 375, 375]);
});

test("todayPortions: eating a planned meal as planned moves nothing", () => {
  const log = { a: { status: "eaten", mealId: "m1" } } as unknown as PlanDayLog;
  assert.equal(run(log, [logged("m1", 500)]).scale, 1);
});

test("todayPortions: yesterday's and deleted meals don't count", () => {
  const yesterday = new Date(2026, 11, 19, 14, 0);
  assert.equal(run({}, [logged("x", 900, yesterday), logged("y", 900, today, "deleted")]).scale, 1);
});

test("planMealStatus: deleting the logged meal opens the planned one again", () => {
  const log = { a: { status: "eaten", mealId: "m1" }, b: { status: "skipped" } } as unknown as PlanDayLog;
  assert.equal(planMealStatus(log, "a", [logged("m1", 500)]), "eaten");
  assert.equal(planMealStatus(log, "a", [logged("m1", 500, today, "deleted")]), undefined);
  assert.equal(planMealStatus(log, "b", []), "skipped");
  assert.equal(planMealStatus(log, "c", []), undefined);
});

test("planTargets: the plan's own targets only when the profile has none", () => {
  const plan = { targetMacros: { protein: 1, carbs: 2, fat: 3 } } as unknown as DietPlan;
  assert.equal(planTargets(plan, targets), targets);
  assert.equal(planTargets(plan, { ...targets, calories: 0 }), plan.targetMacros);
});

test("todayPortions: an eaten meal keeps the calories it was logged with", () => {
  const log = { a: { status: "eaten", mealId: "m1" } } as unknown as PlanDayLog;
  const { meals: shown } = run(log, [logged("m1", 375), logged("x", 500)]);
  assert.equal(shown[0].totalCalories, 375);
  assert.equal(shown[0].foods[0].grams, 75);
  assert.equal(portionOf(meals[0], shown[0]), 0.75);
});

test("portionOf: a meal with no calories counts as the whole portion", () => {
  assert.equal(portionOf({ ...meals[0], totalCalories: 0 }, meals[0]), 1);
});

import assert from "node:assert/strict";
import test from "node:test";
import type { DietPlan, DietPlanMeal, PlanDayLog } from "@/shared/plans";
import { mealsLoggedOnDay, planMealStatus, planTargets, portionOf, reconcilePlanDay, todayPortions } from "./dayPortions";
import { planMealCoverage } from "./planDay";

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

test("todayPortions & reconcilePlanDay: self-logged dinner covers dinner slot and reconciles total (ISSUE-0003)", () => {
  const dayMeals: DietPlanMeal[] = [
    { id: "b", name: "Poha", mealType: "breakfast", foods: [{ name: "Poha", grams: 100, calories: 342, macros: { protein: 10, carbs: 60, fat: 7 } }], totalCalories: 342, totalMacros: { protein: 10, carbs: 60, fat: 7 } },
    { id: "l", name: "Dal Chawal", mealType: "lunch", foods: [{ name: "Dal", grams: 100, calories: 403, macros: { protein: 20, carbs: 65, fat: 7 } }], totalCalories: 403, totalMacros: { protein: 20, carbs: 65, fat: 7 } },
    { id: "s", name: "Chana", mealType: "snack", foods: [{ name: "Chana", grams: 50, calories: 127, macros: { protein: 8, carbs: 20, fat: 2 } }], totalCalories: 127, totalMacros: { protein: 8, carbs: 20, fat: 2 } },
    { id: "d", name: "Roti Sabzi", mealType: "dinner", foods: [{ name: "Roti", grams: 100, calories: 500, macros: { protein: 20, carbs: 80, fat: 11 } }], totalCalories: 500, totalMacros: { protein: 20, carbs: 80, fat: 11 } },
  ];
  const maleTargets = { calories: 2081, protein: 120, carbs: 297, fat: 46 };
  const maleLogged = [
    {
      id: "self-dinner",
      name: "2 boiled eggs and 1 bowl poha",
      mealType: "dinner" as const,
      status: "done" as const,
      createdAt: today.getTime(),
      totalMacros: { calories: 922, protein: 24, carbs: 110, fat: 42 },
    },
  ];
  const loggedToday = mealsLoggedOnDay(maleLogged, today);
  const coverage = planMealCoverage(dayMeals, {}, loggedToday);
  assert.deepEqual(coverage.get("d"), { status: "eaten", source: "logged", meal: maleLogged[0] });
  assert.equal(coverage.has("b"), false);

  const rebalanced = todayPortions({ meals: dayMeals, log: {}, logged: maleLogged, targets: maleTargets, today });
  // Dinner is covered (kept at 922 kcal), NOT shrunk to 0.6x duplicate.
  assert.equal(rebalanced.meals[3].totalCalories, 922);
  // Open meals scale up to fit the remaining 2081 - 922 = 1159 kcal.
  assert.ok(rebalanced.scale > 1);

  const summary = reconcilePlanDay({
    isToday: true,
    meals: rebalanced.meals,
    coverage,
    loggedToday,
    targetKcal: 2081,
  });
  assert.equal(summary.loggedKcal, 922);
  assert.equal(summary.totalKcal, summary.loggedKcal + summary.leftKcal);
  assert.equal(summary.leftKcal, rebalanced.meals[0].totalCalories + rebalanced.meals[1].totalCalories + rebalanced.meals[2].totalCalories);
});

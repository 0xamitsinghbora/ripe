import assert from "node:assert/strict";
import { test } from "node:test";
import type { DietPlan, DietPlanMeal, DietPlanMealFood, PlanWeekDay } from "@/shared/plans";
import { prepTasksForEvening, weekPrep } from "./prep";

const food = (name: string, extra: Partial<DietPlanMealFood> = {}): DietPlanMealFood => ({
  name,
  grams: 150,
  macros: { protein: 10, fat: 5, carbs: 20 },
  calories: 165,
  ...extra,
});
const meal = (id: string, mealType: DietPlanMeal["mealType"], foods: DietPlanMealFood[], extra: Partial<DietPlanMeal> = {}): DietPlanMeal => ({
  id,
  name: id,
  mealType,
  foods,
  totalCalories: 165 * foods.length,
  totalMacros: { protein: 10, fat: 5, carbs: 20 },
  ...extra,
});
const day = (meals: DietPlanMeal[]): PlanWeekDay => ({ meals, totalCalories: 2000, totalMacros: { protein: 100, fat: 60, carbs: 250 } });
const plain = (w: number) => day([meal(`d${w}`, "dinner", [food("Whole Wheat Roti / Phulka")])]);

// 2026-11-30 is a Monday. Days by weekday, 0 = Sunday.
const monday = new Date(2026, 10, 30, 21);
const days = [0, 1, 2, 3, 4, 5, 6].map(plain);
// Tuesday: idli breakfast, rajma dinner, last night's dal reheated at lunch.
days[2] = day([
  meal("b2", "breakfast", [food("Steamed Idli")]),
  meal("l2", "lunch", [food("Cholar Dal (Bengal Gram)", { leftover: true })]),
  meal("d2", "dinner", [food("Rajma Masala (Red Kidney Beans)"), food("Fresh Homemade Dahi (Curd)")]),
]);
// Wednesday: sprouts at a mess lunch, carried from home; the mess's chole needs nothing from the user.
days[3] = day([
  meal("l3", "lunch", [food("Chole Masala (Chickpeas Curry)"), food("Sprouted Moong Chaat with Lemon", { carry: true })], { cook: "mess" }),
  meal("d3", "dinner", [food("Rajma Masala (Red Kidney Beans)")]),
]);
const plan: DietPlan = { id: "p", createdAt: monday.getTime(), days };

void test("Monday evening: soak and ferment for Tuesday, set curd, and start Wednesday's sprouts", () => {
  const tasks = prepTasksForEvening(plan, monday).map((t) => `${t.kind} ${t.food} ${t.date.getDay()}`);
  assert.deepEqual(tasks.sort(), [
    "ferment Steamed Idli 2",
    "set_curd Fresh Homemade Dahi (Curd) 2",
    "soak Rajma Masala (Red Kidney Beans) 2",
    "sprout Sprouted Moong Chaat with Lemon 3",
  ]);
});

void test("a reheated leftover and the mess's own dishes need no prep", () => {
  const foods = prepTasksForEvening(plan, monday).map((t) => t.food);
  assert.ok(!foods.includes("Cholar Dal (Bengal Gram)"));
  const tuesday = prepTasksForEvening(plan, new Date(2026, 11, 1, 21)).map((t) => t.food);
  assert.ok(!tuesday.includes("Chole Masala (Chickpeas Curry)"));
});

void test("a food soaks once an evening, and sprouts aren't asked for twice", () => {
  // Tuesday evening: Wednesday's rajma again (soaked once), sprouts already started Monday.
  const tasks = prepTasksForEvening(plan, new Date(2026, 11, 1, 21));
  assert.deepEqual(tasks.map((t) => `${t.kind} ${t.food}`), ["soak Rajma Masala (Red Kidney Beans)"]);
});

void test("the weekly list keeps only evenings with something to do", () => {
  const evenings = weekPrep(plan, monday);
  assert.deepEqual(evenings.map((e) => e.date.getDay()), [1, 2]);
});

void test("a one-day plan repeats its prep every evening", () => {
  const single: DietPlan = { id: "s", createdAt: 0, days: [day([meal("d", "dinner", [food("Plain Dosa")])])] };
  assert.equal(weekPrep(single, monday).length, 7);
});

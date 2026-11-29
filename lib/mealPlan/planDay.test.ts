import assert from "node:assert/strict";
import { test } from "node:test";
import type { DietPlan, DietPlanMeal, PlanDayLog } from "@/shared/plans";
import { dayKey, planDayFor, replacePlanMeal, weeklyConsistency } from "./planDay";
import { AISLE_ORDER, aisleOf, buildShoppingList, formatGrams } from "./shoppingList";

const meal = (id: string, name: string, grams: number, protein = 20): DietPlanMeal => ({
  id,
  name,
  foods: [{ name, grams, macros: { protein, fat: 10, carbs: 30 }, calories: protein * 4 + 90 + 120 }],
  totalCalories: protein * 4 + 90 + 120,
  totalMacros: { protein, fat: 10, carbs: 30 },
});

// 2026-11-29 is a Sunday.
const sunday = new Date(2026, 10, 29, 9);
const monday = new Date(2026, 10, 30, 9);

const plan: DietPlan = {
  id: "p1",
  createdAt: new Date(2026, 10, 20).getTime(),
  meals: [meal("b", "Egg Bhurji", 200), meal("l", "Chicken Curry", 250), meal("d", "Dal", 300)],
  totalCalories: 1000,
  totalMacros: { protein: 60, fat: 30, carbs: 90 },
  // Meat on weekdays only.
  meatDays: [1, 2, 3, 4, 5],
  vegDay: {
    meals: [meal("vb", "Poha", 200), meal("vl", "Paneer Curry", 250), meal("vd", "Dal", 300)],
    totalCalories: 1000,
    totalMacros: { protein: 60, fat: 30, carbs: 90 },
  },
};

void test("days without meat get the vegetarian day", () => {
  assert.equal(planDayFor(plan, sunday).kind, "veg");
  assert.equal(planDayFor(plan, sunday).meals[0].name, "Poha");
  assert.equal(planDayFor(plan, monday).kind, "main");
  assert.equal(planDayFor({ ...plan, vegDay: undefined }, sunday).kind, "main");
});

void test("replacing a meal recomputes that day's totals and leaves the other day alone", () => {
  const next = replacePlanMeal(plan, "veg", 1, meal("new", "Rajma", 250, 40));
  assert.ok(next.vegDay);
  assert.equal(next.vegDay.meals[1].name, "Rajma");
  assert.equal(next.vegDay.totalMacros.protein, 80);
  assert.equal(next.meals, plan.meals);
  assert.equal(next.totalCalories, plan.totalCalories);

  const main = replacePlanMeal(plan, "main", 0, meal("new", "Oats", 200, 10));
  assert.equal(main.meals[0].name, "Oats");
  assert.equal(main.totalMacros.protein, 50);
  assert.equal(main.vegDay, plan.vegDay);
});

void test("consistency counts eaten over planned, and today only by what's marked", () => {
  const logs = new Map<string, PlanDayLog>([
    // Yesterday (Saturday, a veg day): two of three eaten, one skipped.
    [dayKey(new Date(2026, 10, 28)), { vb: { status: "eaten", at: 1 }, vl: { status: "eaten", at: 1 }, vd: { status: "skipped", at: 1 } }],
    // Today: breakfast eaten, nothing else marked yet.
    [dayKey(sunday), { vb: { status: "eaten", at: 1 } }],
  ]);
  const result = weeklyConsistency(plan, (key) => logs.get(key) ?? {}, sunday);
  assert.equal(result.days, 7);
  assert.equal(result.eaten, 3);
  assert.equal(result.skipped, 1);
  // Six past days of three meals, plus the one marked today.
  assert.equal(result.planned, 19);
  assert.equal(result.percent, 16);
});

void test("days before the plan was made don't count", () => {
  const fresh = { ...plan, createdAt: new Date(2026, 10, 28, 20).getTime() };
  const result = weeklyConsistency(fresh, () => ({}), sunday);
  assert.equal(result.days, 2);
  assert.equal(result.planned, 3);
});

void test("the shopping list sums a week by aisle, meat and veg days each where they fall", () => {
  const sections = buildShoppingList(plan, monday);
  const items = new Map(sections.flatMap((s) => s.items.map((i) => [i.key, i])));
  // Monday to Friday is meat, Saturday and Sunday veg.
  assert.equal(items.get("chicken curry")?.grams, 250 * 5);
  assert.equal(items.get("paneer curry")?.grams, 250 * 2);
  // Dal is in both days: every day.
  assert.equal(items.get("dal")?.grams, 300 * 7);
  assert.equal(items.get("dal")?.aisle, "protein");
  assert.equal(items.get("poha")?.aisle, "grain");
  // Aisles in walking order, biggest amounts first within each.
  const order = sections.map((s) => AISLE_ORDER.indexOf(s.aisle));
  assert.deepEqual(order, [...order].sort((x, y) => x - y));
  const protein = sections.find((s) => s.aisle === "protein")?.items.map((i) => i.grams) ?? [];
  assert.deepEqual(protein, [...protein].sort((x, y) => y - x));
});

void test("aisles are guessed from names when a plan doesn't say", () => {
  assert.equal(aisleOf({ name: "Vegetable Poha with Peanuts" }), "grain");
  assert.equal(aisleOf({ name: "Butter Chicken" }), "protein");
  assert.equal(aisleOf({ name: "Mixed Nuts" }), "fat");
  assert.equal(aisleOf({ name: "Curd / Dahi" }), "dairy");
  assert.equal(aisleOf({ name: "Something new" }), "other");
  assert.equal(aisleOf({ name: "Mixed Nuts", aisle: "other" }), "other");
});

void test("grams read as a shopper would write them", () => {
  assert.equal(formatGrams(745), "750 g");
  assert.equal(formatGrams(2100), "2.1 kg");
  assert.equal(formatGrams(4), "4 g");
});

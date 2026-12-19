import assert from "node:assert/strict";
import { test } from "node:test";
import { usualMealFor } from "./usualMeal";

const DAY = 86_400_000;
const NOW = new Date(2026, 11, 20, 12).getTime();
const meal = (id: string, name: string, daysAgo: number, calories = 400, mealType: "lunch" | "dinner" = "lunch") => ({
  id,
  name,
  status: "done" as const,
  createdAt: NOW - daysAgo * DAY,
  mealType,
  totalMacros: { calories, protein: 20, carbs: 40, fat: 10 },
});

test("usualMealFor: three logs in two weeks make a usual meal, with the newest portion", () => {
  const history = [meal("new", "Dal and rice", 1, 445), meal("b", "dal and rice ", 4), meal("c", "Dal and rice", 9)];
  assert.deepEqual(usualMealFor("lunch", history, NOW), { mealId: "new", name: "Dal and rice", calories: 445 });
});

test("usualMealFor: nothing for two logs, older ones, or another slot", () => {
  const two = [meal("a", "Poha", 1), meal("b", "Poha", 2)];
  assert.equal(usualMealFor("lunch", two, NOW), null);
  assert.equal(usualMealFor("lunch", [...two, meal("c", "Poha", 15)], NOW), null);
  assert.equal(usualMealFor("lunch", [...two, meal("c", "Poha", 3, 400, "dinner")], NOW), null);
  assert.equal(usualMealFor("lunch", [], NOW), null);
});

test("usualMealFor: a deleted meal doesn't count, and the most frequent wins", () => {
  const poha = [1, 3, 5].map((d) => meal(`p${d}`, "Poha", d));
  const dal = [2, 4, 6, 8].map((d) => meal(`d${d}`, "Dal", d));
  assert.equal(usualMealFor("lunch", [...poha, ...dal], NOW)?.name, "Dal");
  const deleted = { ...poha[0], status: "deleted" as const };
  assert.equal(usualMealFor("lunch", [deleted, poha[1], poha[2]], NOW), null);
});

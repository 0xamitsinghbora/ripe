import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { MealItemInput, MealType } from "@/shared/domain";
import { captureSuggestions, suggestionMeta } from "./suggestions";

const DAY = 86_400_000;
const NOW = 100 * DAY;

const item = (name: string, calories = 100, grams = 100) =>
  ({ name, grams, macrosPer100g: { calories, protein: 0, carbs: 0, fat: 0 } }) as MealItemInput;
let nextId = 0;
const meal = (
  name: string,
  daysAgo: number,
  mealType: MealType,
  calories = 400,
  status: "done" | "error" = "done",
) => ({
  id: `m${++nextId}`,
  name,
  status,
  createdAt: NOW - daysAgo * DAY,
  mealType,
  totalMacros: { calories, protein: 0, carbs: 0, fat: 0 },
});
const base = { meals: [], foods: [], recipes: [], query: "", slot: "dinner" as const, now: NOW };
const names = (list: { name: string }[]) => list.map((s) => s.name);

describe("captureSuggestions", () => {
  it("is empty with nothing logged", () => {
    assert.deepEqual(captureSuggestions(base), []);
  });

  it("puts this slot's usual meals first and stops at three", () => {
    const meals = [
      meal("Poha", 1, "breakfast"),
      meal("Poha", 2, "breakfast"),
      meal("Dal rice", 3, "dinner"),
      meal("Khichdi", 4, "dinner"),
      meal("Khichdi", 9, "dinner"),
      meal("Salad", 20, "lunch"),
    ];
    assert.deepEqual(names(captureSuggestions({ ...base, meals })), ["Khichdi", "Dal rice", "Poha"]);
  });

  it("counts this week and keeps the newest copy of a meal", () => {
    const newest = meal("Dal rice", 1, "dinner", 500);
    const meals = [meal("dal rice ", 8, "dinner", 300), newest, meal("Dal rice", 2, "dinner", 450)];
    const [first] = captureSuggestions({ ...base, meals });
    assert.equal(first.thisWeek, 2);
    assert.equal(first.calories, 500);
    assert.deepEqual(first.source, { type: "meal", mealId: newest.id });
  });

  it("leaves out failed and old meals", () => {
    const meals = [meal("Broken", 1, "dinner", 400, "error"), meal("Ancient", 61, "dinner")];
    assert.deepEqual(captureSuggestions({ ...base, meals }), []);
  });

  it("filters by what's typed, in meals, recipes and foods, ignoring case", () => {
    const list = captureSuggestions({
      ...base,
      query: " DAL",
      meals: [meal("Dal rice", 1, "dinner"), meal("Poha", 1, "dinner")],
      recipes: [{ id: "r1", name: "Dal makhani", items: [item("x", 200, 150)], timesLogged: 1 }],
      foods: [{ item: item("Moong dal", 100, 50), timesLogged: 5 }],
    });
    assert.deepEqual(names(list), ["Dal rice", "Moong dal", "Dal makhani"]);
    assert.equal(list[1].calories, 50);
    assert.equal(list[2].calories, 300);
  });

  it("shows one name once, and the whole meal wins", () => {
    const list = captureSuggestions({
      ...base,
      meals: [meal("Curd", 1, "dinner")],
      foods: [{ item: item("curd"), timesLogged: 9 }],
    });
    assert.deepEqual(
      list.map((s) => s.source.type),
      ["meal"],
    );
  });

  it("returns nothing when nothing matches", () => {
    assert.deepEqual(captureSuggestions({ ...base, query: "zzz", meals: [meal("Curd", 1, "dinner")] }), []);
  });
});

describe("suggestionMeta", () => {
  it("says how often, or only the calories", () => {
    assert.equal(suggestionMeta({ calories: 445.4, thisWeek: 4 }), "445 kcal · 4 times this week");
    assert.equal(suggestionMeta({ calories: 1445, thisWeek: 1 }), "1,445 kcal · once this week");
    assert.equal(suggestionMeta({ calories: 380, thisWeek: 0 }), "380 kcal");
  });
});

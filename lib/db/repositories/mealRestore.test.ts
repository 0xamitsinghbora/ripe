import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Meal, MealItem } from "@/shared/domain";
import { withRestoredMeal } from "./mealRestore";

const meal = (id: string, createdAt: number) => ({ id, status: "done", createdAt, updatedAt: createdAt }) as Meal;
const item = (id: string, mealId: string) => ({ id, mealId, name: id }) as MealItem;

describe("withRestoredMeal", () => {
  it("puts the meal back in time order with its items", () => {
    const result = withRestoredMeal(
      [meal("a", 1), meal("c", 3)],
      [item("a1", "a")],
      { meal: meal("b", 2), items: [item("b1", "b"), item("b2", "b")] },
    );
    assert.deepEqual(result.meals.map((m) => m.id), ["a", "b", "c"]);
    assert.deepEqual(result.items.map((i) => i.id), ["a1", "b1", "b2"]);
  });

  it("does nothing when the meal is already there", () => {
    const meals = [meal("b", 2)];
    const items = [item("b1", "b")];
    const result = withRestoredMeal(meals, items, { meal: meal("b", 2), items: [item("b1", "b")] });
    assert.deepEqual(result, { meals, items });
  });

  it("restores into an empty log", () => {
    const result = withRestoredMeal([], [], { meal: meal("x", 5), items: [] });
    assert.deepEqual(result.meals.map((m) => m.id), ["x"]);
  });
});

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Meal, MealItem } from "@/shared/domain";
import { withInterruptedSettled, withRestoredMeal } from "./mealRestore";

const meal = (id: string, createdAt: number) => ({ id, status: "done", createdAt, updatedAt: createdAt }) as Meal;
const item = (id: string, mealId: string) => ({ id, mealId, name: id }) as MealItem;

describe("withInterruptedSettled", () => {
  const reading = (id: string) => ({ ...meal(id, 1), status: "processing" }) as Meal;

  it("fails a photo cut off, keeps a meal that has foods, leaves queued ones", () => {
    const result = withInterruptedSettled(
      [meal("done", 1), reading("photo"), reading("fixing"), reading("queued")],
      (id) => id === "fixing",
      (id) => id === "queued",
    );
    assert.deepEqual(result?.map((m) => m.status), ["done", "error", "done", "processing"]);
  });

  it("is null when nothing was cut off", () => {
    assert.equal(withInterruptedSettled([meal("a", 1)], () => false, () => false), null);
    assert.equal(withInterruptedSettled([], () => false, () => false), null);
  });
});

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

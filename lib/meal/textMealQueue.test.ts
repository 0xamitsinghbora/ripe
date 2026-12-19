import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { dueQueuedMeals, expiredQueuedMeals, QUEUE_GIVE_UP_MS, type QueuedTextMeal } from "./textMealQueue";

const MIN = 60_000;
const entry = (mealId: string, queuedAt: number, attempts = 0, lastTriedAt?: number): QueuedTextMeal => ({
  mealId,
  description: "2 rotis and dal",
  queuedAt,
  attempts,
  lastTriedAt,
});

describe("dueQueuedMeals", () => {
  it("tries new entries at once, oldest first", () => {
    const due = dueQueuedMeals([entry("b", 2000), entry("a", 1000)], 3000);
    assert.deepEqual(due.map((e) => e.mealId), ["a", "b"]);
  });

  it("waits longer after each failed try", () => {
    const now = 100 * MIN;
    assert.equal(dueQueuedMeals([entry("a", 0, 1, now - 30_000)], now).length, 0);
    assert.equal(dueQueuedMeals([entry("a", 0, 1, now - MIN)], now).length, 1);
    assert.equal(dueQueuedMeals([entry("a", 0, 3, now - 10 * MIN)], now).length, 0);
    assert.equal(dueQueuedMeals([entry("a", 0, 3, now - 15 * MIN)], now).length, 1);
    assert.equal(dueQueuedMeals([entry("a", 0, 9, now - 59 * MIN)], now).length, 0);
  });

  it("skips the waits once the server is back", () => {
    const now = 100 * MIN;
    assert.equal(dueQueuedMeals([entry("a", 0, 9, now - MIN)], now, true).length, 1);
    assert.equal(dueQueuedMeals([entry("a", now - QUEUE_GIVE_UP_MS)], now, true).length, 0);
  });

  it("stops trying after a week", () => {
    const now = QUEUE_GIVE_UP_MS + 1;
    assert.equal(dueQueuedMeals([entry("a", 0)], now).length, 0);
    assert.deepEqual(expiredQueuedMeals([entry("a", 0), entry("b", now - MIN)], now).map((e) => e.mealId), ["a"]);
  });

  it("handles an empty queue", () => {
    assert.deepEqual(dueQueuedMeals([], 0), []);
  });
});

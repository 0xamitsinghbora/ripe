import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { dayOf } from "@/lib/progress/streaks";
import { daysSinceLastLog, missedDays, usualMeals } from "./comingBack";

const now = new Date(2026, 6, 10, 20).getTime();
const at = (daysAgo: number, hour = 13) => {
  const d = new Date(now);
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, 0, 0, 0);
  return d.getTime();
};
const meal = (id: string, daysAgo: number, name = "Dal rice", mealType: "lunch" | "breakfast" = "lunch") => ({
  id,
  status: "done" as const,
  createdAt: at(daysAgo),
  name,
  mealType,
});

describe("coming back", () => {
  it("counts days since the last real log", () => {
    assert.equal(daysSinceLastLog([meal("a", 0)], now), 0);
    assert.equal(daysSinceLastLog([meal("a", 5), meal("b", 9)], now), 5);
    assert.equal(daysSinceLastLog([{ ...meal("a", 1), estimated: true as const }, meal("b", 4)], now), 4);
    assert.equal(daysSinceLastLog([{ ...meal("a", 1), status: "deleted" as const }], now), null);
    assert.equal(daysSinceLastLog([], now), null);
  });

  it("lists the days missed, not today or the last logged day", () => {
    assert.deepEqual(missedDays([meal("a", 4)], now), [dayOf(at(3)), dayOf(at(2)), dayOf(at(1))]);
    assert.deepEqual(missedDays([meal("a", 1)], now), []);
  });

  it("finds the usual meal per slot", () => {
    const usual = usualMeals(
      [
        meal("1", 10, "Poha", "breakfast"),
        meal("2", 9, "Poha", "breakfast"),
        meal("3", 8, "Upma", "breakfast"),
        meal("4", 7, "Dal rice"),
        meal("5", 6, "Rajma rice"),
        meal("6", 40, "Rajma rice"),
      ],
      now,
    );
    assert.deepEqual(usual, [
      { mealType: "breakfast", name: "Poha", copyFromId: "2" },
      { mealType: "lunch", name: "Rajma rice", copyFromId: "5" },
    ]);
  });
});

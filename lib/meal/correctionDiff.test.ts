import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { correctionDiff } from "./correctionDiff";

const food = (name: string, grams: number, per100: number) => ({ name, grams, macrosPer100g: { calories: per100 } });

describe("correctionDiff", () => {
  it("lists only changed foods with before and after", () => {
    const before = [food("Dal tadka", 200, 90), food("Roti", 80, 300), food("Jeera rice", 160, 131.25)];
    const after = [food("Dal tadka", 200, 90), food("Roti", 80, 375), food("Jeera rice", 240, 131.25)];
    const diff = correctionDiff(before, after);
    assert.deepEqual(diff.rows, [
      { name: "Roti", before: { grams: 80, kcal: 240 }, after: { grams: 80, kcal: 300 } },
      { name: "Jeera rice", before: { grams: 160, kcal: 210 }, after: { grams: 240, kcal: 315 } },
    ]);
    assert.equal(diff.totalBefore, 630);
    assert.equal(diff.totalAfter, 795);
  });

  it("shows added and removed foods", () => {
    const diff = correctionDiff([food("Aloo gobi", 100, 120)], [food("Raita", 100, 60)]);
    assert.deepEqual(diff.rows, [
      { name: "Raita", after: { grams: 100, kcal: 60 } },
      { name: "Aloo gobi", before: { grams: 100, kcal: 120 } },
    ]);
  });

  it("matches names loosely and repeated foods one to one", () => {
    const diff = correctionDiff([food("Roti", 40, 300), food("roti ", 40, 300)], [food("ROTI", 40, 300), food("Roti", 40, 300)]);
    assert.deepEqual(diff.rows, []);
  });

  it("handles an empty meal", () => {
    assert.deepEqual(correctionDiff([], []), { rows: [], totalBefore: 0, totalAfter: 0 });
  });
});

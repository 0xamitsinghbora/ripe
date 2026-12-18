import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { menuScanContext } from "./menuScanContext";

describe("menuScanContext", () => {
  it("sends what's left of the day", () => {
    assert.deepEqual(
      menuScanContext({
        targetKcal: 2000,
        targetProtein: 100,
        eaten: [{ totalMacros: { calories: 880.4, protein: 48 } }, {}],
        diet: "vegetarian",
        allergies: ["peanuts"],
      }),
      { kcalLeft: 1120, proteinLeft: 52, diet: "vegetarian", allergies: ["peanuts"] },
    );
  });

  it("can go below zero and leaves empty fields out", () => {
    assert.deepEqual(
      menuScanContext({ targetKcal: 1500, targetProtein: 80, eaten: [{ totalMacros: { calories: 1700, protein: 90 } }], allergies: [] }),
      { kcalLeft: -200, proteinLeft: -10 },
    );
  });
});

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { combineFamilyPrep, familyShoppingList, familyStatusLevel, normalizeInviteCode, type FamilyMemberStatus } from "./family";

const D = "2025-03-10";

describe("combineFamilyPrep", () => {
  it("cooks a shared food once, with each portion", () => {
    const groups = combineFamilyPrep(
      [
        { name: "Asha", meals: [{ day: D, mealType: "dinner", foods: [{ name: "Toor Dal", grams: 152 }, { name: "Roti", grams: 80 }] }] },
        { name: "Ravi", meals: [{ day: D, mealType: "dinner", foods: [{ name: "toor dal ", grams: 220 }, { name: "Paneer Bhurji", grams: 120 }] }] },
        { name: "Mira", meals: [{ day: "2025-03-11", mealType: "dinner", foods: [{ name: "Toor Dal", grams: 100 }] }] },
      ],
      D,
    );
    assert.equal(groups.length, 1);
    assert.equal(groups[0].mealType, "dinner");
    assert.deepEqual(groups[0].dishes[0], {
      name: "Toor Dal",
      totalGrams: 370,
      portions: [{ name: "Ravi", grams: 220 }, { name: "Asha", grams: 150 }],
    });
    assert.deepEqual(groups[0].dishes.slice(1).map((d) => d.name), ["Paneer Bhurji", "Roti"]);
  });

  it("orders meals through the day and adds up repeats", () => {
    const groups = combineFamilyPrep(
      [{ name: "Asha", meals: [
        { day: D, mealType: "dinner", foods: [{ name: "Rice", grams: 100 }] },
        { day: D, mealType: "breakfast", foods: [{ name: "Poha", grams: 150 }, { name: "Poha", grams: 50 }, { name: "Tea", grams: 0 }] },
      ] }],
      D,
    );
    assert.deepEqual(groups.map((g) => g.mealType), ["breakfast", "dinner"]);
    assert.deepEqual(groups[0].dishes, [{ name: "Poha", totalGrams: 200, portions: [{ name: "Asha", grams: 200 }] }]);
  });

  it("is empty with nothing planned", () => {
    assert.deepEqual(combineFamilyPrep([], D), []);
  });
});

describe("familyStatusLevel", () => {
  const status = (patch: Partial<FamilyMemberStatus> = {}): FamilyMemberStatus => ({
    day: D, mealsLogged: 2, caloriesPct: 80, proteinPct: 70, workoutDone: false, streakDays: 3, ...patch,
  });
  it("reads the day", () => {
    assert.equal(familyStatusLevel(status(), D), "on_track");
    assert.equal(familyStatusLevel(status({ proteinPct: 30 }), D), "behind");
    assert.equal(familyStatusLevel(status({ caloriesPct: 140 }), D), "behind");
    assert.equal(familyStatusLevel(status({ mealsLogged: 0 }), D), "not_logged");
    assert.equal(familyStatusLevel(status({ day: "2025-03-09" }), D), "stale");
    assert.equal(familyStatusLevel(undefined, D), "stale");
  });
});

describe("familyShoppingList", () => {
  it("adds each food up across meals and days", () => {
    const dal = { name: "Toor Dal", totalGrams: 300, portions: [] };
    const list = familyShoppingList([
      [{ mealType: "lunch", dishes: [dal] }, { mealType: "dinner", dishes: [{ ...dal, name: "toor dal" }] }],
      [{ mealType: "dinner", dishes: [{ name: "Rice", totalGrams: 400, portions: [] }] }],
    ]);
    assert.deepEqual(list, [{ name: "Toor Dal", totalGrams: 600 }, { name: "Rice", totalGrams: 400 }]);
    assert.deepEqual(familyShoppingList([]), []);
  });
});

describe("normalizeInviteCode", () => {
  it("keeps letters and digits, in capitals", () => {
    assert.equal(normalizeInviteCode(" abcd-2345 "), "ABCD2345");
    assert.equal(normalizeInviteCode("ab cd 23 45"), "ABCD2345");
    assert.equal(normalizeInviteCode(""), "");
  });
});

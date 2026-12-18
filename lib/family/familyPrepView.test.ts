import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { FamilyPrepDish, FamilyPrepMealGroup } from "@/shared/family";
import {
  FAMILY_PREP_DAYS,
  familyShoppingText,
  peopleCooking,
  portionLine,
  prepDays,
  prepFoodName,
  prepMealName,
} from "./familyPrepView";

const dal: FamilyPrepDish = {
  name: "Toor Dal",
  totalGrams: 450,
  portions: [
    { name: "Ravi", grams: 220 },
    { name: "Asha", grams: 150 },
    { name: "Mira", grams: 80 },
  ],
};

describe("prepDays", () => {
  it("is today, tomorrow and the weekday after", () => {
    // Friday 15 January 2027.
    const days = prepDays(new Date(2027, 0, 15));
    assert.equal(days.length, FAMILY_PREP_DAYS);
    assert.deepEqual(days, [
      { key: "2027-01-15", label: "Today" },
      { key: "2027-01-16", label: "Tomorrow" },
      { key: "2027-01-17", label: "Sunday" },
    ]);
  });

  it("crosses a month end", () => {
    assert.deepEqual(
      prepDays(new Date(2027, 0, 31)).map((d) => d.key),
      ["2027-01-31", "2027-02-01", "2027-02-02"],
    );
  });
});

describe("prepFoodName", () => {
  it("tidies database labels but keeps the Jain tag", () => {
    assert.equal(prepFoodName("Boiled Eggs (Desi / Farm)"), "Boiled Eggs");
    assert.equal(prepFoodName("Aloo Sabzi (Jain Friendly)"), "Aloo Sabzi (Jain Friendly)");
  });
});

describe("portionLine", () => {
  it("lists each person's portion in order", () => {
    assert.equal(portionLine(dal), "Ravi 220 g · Asha 150 g · Mira 80 g");
  });

  it("uses pieces for foods counted in pieces", () => {
    const roti: FamilyPrepDish = { name: "Roti", totalGrams: 200, portions: [{ name: "Ravi", grams: 120 }, { name: "Asha", grams: 80 }] };
    assert.equal(portionLine(roti), "Ravi 3 pcs · Asha 2 pcs");
  });
});

describe("peopleCooking", () => {
  it("counts each person once across meals", () => {
    const groups: FamilyPrepMealGroup[] = [
      { mealType: "lunch", dishes: [dal] },
      { mealType: "dinner", dishes: [{ name: "Rice", totalGrams: 150, portions: [{ name: "Asha", grams: 150 }] }] },
    ];
    assert.deepEqual(peopleCooking(groups), ["Ravi", "Asha", "Mira"]);
  });

  it("is empty with no plans", () => {
    assert.deepEqual(peopleCooking([]), []);
  });
});

describe("prepMealName", () => {
  it("names each meal", () => {
    assert.equal(prepMealName("breakfast"), "Breakfast");
    assert.equal(prepMealName("snack"), "Snack");
  });
});

describe("familyShoppingText", () => {
  it("writes a list to share", () => {
    assert.equal(
      familyShoppingText([{ name: "Toor Dal", totalGrams: 1350 }, { name: "Milk", totalGrams: 300 }], 3),
      "Family shopping for 3 days\n• Toor Dal: 1.4 kg\n• Milk: 290 ml",
    );
  });

  it("still has a heading when empty", () => {
    assert.equal(familyShoppingText([], 3), "Family shopping for 3 days");
  });
});

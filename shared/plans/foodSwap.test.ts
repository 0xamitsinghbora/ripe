import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { suggestFoodSwaps, withSwappedFood } from "./foodSwap";
import { findPlanFoodTemplate } from "./regionalDatabases";

const rice = { name: "Steamed Brown Rice", grams: 160, macros: { protein: 4.2, carbs: 36.8, fat: 1.4 }, calories: 177 };
const base = { mealTime: "lunch" as const, diet: "vegetarian" as const, allergies: [] };

describe("suggestFoodSwaps", () => {
  it("offers other grains at about the same calories", () => {
    const options = suggestFoodSwaps({ ...base, food: rice, count: 5 });
    assert.ok(options.length > 0);
    for (const o of options) {
      assert.equal(findPlanFoodTemplate(o.food.name)?.category, "grain");
      assert.ok(Math.abs((o.food.calories ?? 0) - 177) <= 177 * 0.15, o.food.name);
      assert.notEqual(o.food.name, rice.name);
      assert.equal(o.food.grams % 5, 0);
    }
  });

  it("respects allergies, dislikes and the meal's other foods", () => {
    const options = suggestFoodSwaps({
      ...base,
      food: rice,
      allergies: ["gluten"],
      avoid: ["roti"],
      count: 20,
    });
    for (const o of options) {
      assert.ok(!findPlanFoodTemplate(o.food.name)?.allergens.includes("gluten"), o.food.name);
      assert.doesNotMatch(o.food.name.toLowerCase(), /roti/);
    }
  });

  it("is deterministic", () => {
    assert.deepEqual(suggestFoodSwaps({ ...base, food: rice }), suggestFoodSwaps({ ...base, food: rice }));
  });

  it("never offers a serving too big to eat", () => {
    const food = { name: "Low-Fat Paneer Bhurji", grams: 185, macros: { protein: 33, carbs: 8, fat: 20 }, calories: 350 };
    const options = suggestFoodSwaps({ ...base, food, count: 50 });
    assert.ok(options.length > 0);
    assert.ok(options.every((option) => option.food.grams <= 400));
  });

  it("returns nothing for a food not in the tables or with no calories", () => {
    assert.deepEqual(suggestFoodSwaps({ ...base, food: { ...rice, name: "Mystery stew" } }), []);
    assert.deepEqual(suggestFoodSwaps({ ...base, food: { ...rice, calories: 0 } }), []);
  });
});

describe("withSwappedFood", () => {
  const dal = { name: "Toor Dal", grams: 150, macros: { protein: 9, carbs: 20, fat: 3 }, calories: 150 };
  const meal = { name: "Dal & Brown Rice", foods: [dal, rice], totalCalories: 327, totalMacros: { protein: 13.2, carbs: 56.8, fat: 4.4 } };

  it("swaps the food, renames the meal and recomputes totals", () => {
    const option = suggestFoodSwaps({ ...base, food: rice })[0];
    const next = withSwappedFood(meal, 1, option);
    assert.equal(next.foods[1], option.food);
    assert.equal(next.foods[0], dal);
    assert.equal(next.totalCalories, 150 + (option.food.calories ?? 0));
    assert.equal(next.name, `Dal & ${option.label}`);
  });

  it("leaves the meal alone for a bad index", () => {
    const option = suggestFoodSwaps({ ...base, food: rice })[0];
    assert.equal(withSwappedFood(meal, 5, option), meal);
  });
});

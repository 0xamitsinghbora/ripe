import assert from "node:assert/strict";
import { test } from "node:test";
import { amountParts, foodUnit, stepGrams } from "@/shared/food/foodUnits";

void test("drinks are in ml, switching to L", () => {
  assert.deepEqual(amountParts("Milk, whole, 3.25% milkfat", 257), { value: 250, unit: "ml" });
  assert.deepEqual(amountParts("masala chai", 150), { value: 150, unit: "ml" });
  assert.deepEqual(amountParts("mango lassi", 300), { value: 290, unit: "ml" });
  assert.deepEqual(amountParts("Water, tap", 1500), { value: 1.5, unit: "L" });
});

void test("dishes are weighed, switching to kg", () => {
  assert.deepEqual(amountParts("chicken biryani", 352), { value: 350, unit: "g" });
  assert.deepEqual(amountParts("chicken biryani", 1200), { value: 1.2, unit: "kg" });
  assert.equal(foodUnit("egg fried rice").unit, "g");
  assert.equal(foodUnit("Chocolate, milk").unit, "g");
  assert.equal(foodUnit("cereal with milk").unit, "g");
  assert.equal(foodUnit("Skimmed-Milk Paneer Tikka (Grilled)").unit, "g");
  assert.equal(foodUnit("Raw Banana (Kacha Kela) Poriyal").unit, "g");
  assert.equal(foodUnit("aloo paratha").unit, "piece");
});

void test("whole foods are counted", () => {
  assert.deepEqual(amountParts("roti", 80), { value: 2, unit: "piece" });
  assert.deepEqual(amountParts("Egg, whole, raw, fresh", 100), { value: 2, unit: "piece" });
  assert.deepEqual(amountParts("Bread, naan", 90), { value: 1, unit: "piece" });
  assert.deepEqual(amountParts("Bread, white", 56), { value: 2, unit: "slice" });
  assert.equal(foodUnit("apple juice").unit, "ml");
});

void test("a sliver of a countable food falls back to grams", () => {
  assert.deepEqual(amountParts("egg, whole, raw", 10), { value: 10, unit: "g" });
});

void test("steps snap to the unit's grid", () => {
  const milk = foodUnit("milk");
  // 237 ml → + → 250 ml
  assert.equal(stepGrams(milk, 237 * 1.03, 1), 257.5);
  const roti = foodUnit("roti");
  assert.equal(stepGrams(roti, 40, 1), 80);
  assert.equal(stepGrams(roti, 40, -1), null);
  assert.equal(stepGrams(foodUnit("biryani"), 350, -1), 325);
});

import assert from "node:assert/strict";
import { test } from "node:test";
import { fallbackSwaps } from "./productSwaps";
import { productVerdict, type ProductFacts } from "./productVerdict";

const cola: ProductFacts = { name: "Cola", liquid: true, per100g: { kcal: 44, protein: 0, carbs: 11, fat: 0, sugar: 11 } };
const chips: ProductFacts = { name: "Chips", per100g: { kcal: 540, protein: 6, carbs: 52, fat: 34, saturatedFat: 14, sodiumMg: 700 } };

void test("a drink gets drinks, a snack gets snacks", () => {
  const drinks = fallbackSwaps(cola, productVerdict(cola, {}), {});
  assert.ok(drinks.length > 0);
  assert.ok(drinks.some((s) => /nimbu/i.test(s.name)));
  const snacks = fallbackSwaps(chips, productVerdict(chips, {}), {});
  assert.equal(snacks.length, 3);
  assert.ok(snacks.every((s) => !/pani|chaas|soda|coconut water/i.test(s.name)));
});

void test("swaps respect a vegan diet and allergies", () => {
  const vegan = fallbackSwaps(cola, productVerdict(cola, {}), { diet: "vegan" });
  assert.ok(vegan.every((s) => !/chaas/i.test(s.name)));
  const nutFree = fallbackSwaps(chips, productVerdict(chips, {}), { allergies: ["nuts", "soy"] });
  assert.ok(nutFree.every((s) => !/nuts/i.test(s.name)));
});

void test("a good pick needs no swaps", () => {
  const chana: ProductFacts = { name: "Chana", per100g: { kcal: 370, protein: 22, carbs: 58, fat: 5, sugar: 2, fiber: 17 } };
  assert.deepEqual(fallbackSwaps(chana, productVerdict(chana, {}), {}), []);
});

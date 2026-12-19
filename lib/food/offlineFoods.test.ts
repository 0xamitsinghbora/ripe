import assert from "node:assert/strict";
import { test } from "node:test";
import { offlineFoodItem, searchOfflineFoods, usualPortionGrams } from "./offlineFoods";

void test("everyday Indian staples are found with no internet", () => {
  for (const [query, expected] of [
    ["boiled egg", /egg/i],
    ["anda", /egg/i],
    ["banana", /banana/i],
    ["milk", /milk/i],
    ["curd", /(curd|dahi)/i],
    ["dahi", /(curd|dahi)/i],
    ["mess dal", /dal/i],
    ["dal", /dal/i],
    ["roti", /roti/i],
  ] as const) {
    const found = searchOfflineFoods(query);
    assert.ok(found.length > 0, query);
    assert.match(found[0].name, expected, `${query}: ${found.map((f) => f.name).join(", ")}`);
  }
  assert.deepEqual(searchOfflineFoods("   "), []);
  assert.deepEqual(searchOfflineFoods("zzqx"), []);
});

void test("a found food logs at its usual portion with calories", () => {
  const [egg] = searchOfflineFoods("boiled egg");
  const item = offlineFoodItem(egg, "id-1");
  assert.equal(item.grams, 100, "2 whole eggs");
  assert.ok(item.macrosPer100g.calories > 100, String(item.macrosPer100g.calories));
  assert.ok(Math.abs(item.macrosPer100g.protein - egg.macrosPer100g.protein) < 0.2);
});

void test("offline search understands the same spellings as the server", () => {
  for (const [query, expected] of [
    ["chapati", /roti/i],
    ["idly", /idli/i],
    ["daal", /dal/i],
    ["yoghurt", /(curd|dahi)/i],
  ] as const) {
    const found = searchOfflineFoods(query);
    assert.ok(found.length > 0, query);
    assert.match(found[0].name, expected, `${query}: ${found.map((f) => f.name).join(", ")}`);
  }
});

void test("usualPortionGrams: whole pieces when counted, as listed when weighed", () => {
  assert.equal(usualPortionGrams({ name: "Roti", defaultGrams: 100 }), 80);
  assert.equal(usualPortionGrams({ name: "Roti", defaultGrams: 20 }), 40);
  assert.equal(usualPortionGrams({ name: "Cooked dal", defaultGrams: 150 }), 150);
});

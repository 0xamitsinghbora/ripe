import assert from "node:assert/strict";
import { test } from "node:test";
import { shoppingListText } from "./shoppingText";

const sections = [
  { aisle: "veg" as const, items: [{ key: "onion", name: "Onion raw", grams: 400 }, { key: "tomato", name: "Tomato raw", grams: 300 }] },
  { aisle: "grain" as const, items: [{ key: "atta", name: "Atta", grams: 1200 }] },
];

test("shoppingListText: by aisle, without what's ticked", () => {
  const text = shoppingListText(sections, new Set(["tomato"]), "15 to 21 Dec", (name) => name.replace(" raw", ""));
  assert.match(text, /^Shopping list, 15 to 21 Dec\n\nVegetables\n• Onion: /);
  assert.match(text, /Grains and breads\n• Atta: 1\.2 kg$/);
  assert.doesNotMatch(text, /Tomato/);
});

test("shoppingListText: an aisle with everything ticked is left out", () => {
  assert.doesNotMatch(shoppingListText(sections, new Set(["atta"]), "today"), /Grains/);
});

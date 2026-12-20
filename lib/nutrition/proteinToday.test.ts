import assert from "node:assert/strict";
import { test } from "node:test";
import { proteinToGo, topProteinSources } from "./proteinToday";

test("proteinToGo: the smallest foods that close the gap", () => {
  assert.equal(proteinToGo(100, 110, undefined, []), "10\u00A0g to go. 2 boiled eggs would do it.");
  assert.equal(proteinToGo(65, 110, undefined, []), "45\u00A0g to go. 100\u00A0g of paneer and a piece of grilled chicken would do it.");
});

test("proteinToGo: says how far it gets when two foods aren't enough", () => {
  assert.equal(proteinToGo(0, 110, "vegetarian", []), "110\u00A0g to go. 100\u00A0g of paneer and a bowl of soya chunks would add about 43\u00A0g.");
});

test("proteinToGo: respects diet and allergies", () => {
  assert.doesNotMatch(proteinToGo(80, 110, "vegetarian", []), /egg|chicken/);
  assert.doesNotMatch(proteinToGo(60, 110, "vegan", []), /curd|paneer|egg|chicken/);
  assert.doesNotMatch(proteinToGo(60, 110, "vegetarian", ["lactose"]), /curd|paneer/i);
});

test("proteinToGo: reached, or no target", () => {
  assert.equal(proteinToGo(120, 110, undefined, []), "Target reached for today.");
  assert.equal(proteinToGo(10, 0, undefined, []), "");
});

const food = (name: string, grams: number, protein: number) => ({
  name,
  grams,
  macrosPer100g: { calories: 0, protein, carbs: 0, fat: 0 },
});

test("topProteinSources: adds up by name, per logged day, biggest first", () => {
  const items = [food("Paneer", 100, 18), food("paneer", 100, 18), food("Dal", 200, 6), food("Tea", 100, 0.2)];
  assert.deepEqual(topProteinSources(items, 2), [
    { name: "Paneer", gramsPerDay: 18 },
    { name: "Dal", gramsPerDay: 6 },
  ]);
  assert.deepEqual(topProteinSources(items, 0), []);
  assert.equal(topProteinSources(items, 2, 1).length, 1);
});

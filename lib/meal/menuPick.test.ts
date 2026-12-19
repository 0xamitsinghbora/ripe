import assert from "node:assert/strict";
import { test } from "node:test";
import { menuPickAmount, menuPickMacros } from "./menuPick";

const tikka = { name: "Chicken tikka", portion: "6 pieces", kcalMin: 360, kcalMax: 420, proteinG: 45, reason: "45 g protein" };

test("menuPickAmount: the portion and an honest range", () => {
  assert.equal(menuPickAmount(tikka), "6 pieces · 360 to 420 kcal");
  assert.equal(menuPickAmount({ ...tikka, portion: " ", kcalMax: 360 }), "about 360 kcal");
});

test("menuPickMacros: the middle of the range, its protein, and the rest shared", () => {
  assert.deepEqual(menuPickMacros(tikka), { calories: 390, protein: 45, carbs: 26, fat: 12 });
  // No protein read, and one that can't be: never more than the calories hold.
  assert.equal(menuPickMacros({ ...tikka, proteinG: undefined }).protein, 0);
  assert.deepEqual(menuPickMacros({ ...tikka, proteinG: 300 }), { calories: 390, protein: 98, carbs: 0, fat: 0 });
});

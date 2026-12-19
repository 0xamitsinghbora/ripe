import assert from "node:assert/strict";
import { test } from "node:test";
import { FESTIVALS } from "@/shared/nutrition/festivals";
import { FESTIVAL_FOODS } from "./festivalFoods";

test("every festival has foods, and their macros add up to their calories", () => {
  for (const festival of FESTIVALS) {
    assert.ok(FESTIVAL_FOODS[festival].length >= 4, festival);
    for (const { name, macros } of FESTIVAL_FOODS[festival]) {
      const kcal = macros.protein * 4 + macros.carbs * 4 + macros.fat * 9;
      assert.ok(Math.abs(kcal - macros.calories) <= Math.max(5, macros.calories * 0.05), `${name}: ${kcal} vs ${macros.calories}`);
    }
  }
});

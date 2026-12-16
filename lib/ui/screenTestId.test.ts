import assert from "node:assert/strict";
import { test } from "node:test";
import { screenTestId } from "./screenTestId";

void test("drops group parentheses and joins scope and route", () => {
  assert.equal(screenTestId("", "(home)/calories"), "screen-home-calories");
  assert.equal(screenTestId("mealPlan", "shopping"), "screen-mealPlan-shopping");
  assert.equal(screenTestId("workout", "statistics/bodyweight"), "screen-workout-statistics-bodyweight");
  assert.equal(screenTestId("tabs", "index"), "screen-tabs-index");
});

void test("nested navigators get no id of their own", () => {
  assert.equal(screenTestId("", "(tabs)"), undefined);
  assert.equal(screenTestId("", "(mealPlan)"), undefined);
});

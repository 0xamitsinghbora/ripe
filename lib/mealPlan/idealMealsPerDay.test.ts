import assert from "node:assert/strict";
import { test } from "node:test";
import { idealMealsPerDay, resolveMealsPerDay } from "@/shared/plans/idealMealsPerDay";

test("small targets get three meals", () => {
  assert.equal(idealMealsPerDay(1500, "lose"), 3);
  assert.equal(idealMealsPerDay(2000, "maintain"), 3);
});

test("bigger targets add an evening snack, and gaining adds it sooner", () => {
  assert.equal(idealMealsPerDay(2200, "maintain"), 4);
  assert.equal(idealMealsPerDay(1900, "gain"), 4);
});

test("in India even small targets get evening chai and a snack", () => {
  assert.equal(idealMealsPerDay(1500, "lose", { india: true }), 4);
  assert.equal(idealMealsPerDay(3000, "gain", { india: true }), 5);
});

test("very big targets get five meals", () => {
  assert.equal(idealMealsPerDay(3000, "gain"), 5);
});

test("the user's pick wins when it is offered, else the ideal", () => {
  assert.equal(resolveMealsPerDay(5, 1600, "lose"), 5);
  assert.equal(resolveMealsPerDay(undefined, 2200, "maintain"), 4);
  assert.equal(resolveMealsPerDay(8, 1600, "lose"), 3);
});

void test("two meals (Ramzan, a fast) can be picked but is never the ideal (ISS-032)", () => {
  assert.equal(resolveMealsPerDay(2, 1600, "lose"), 2);
  assert.equal(resolveMealsPerDay(undefined, 1200, "lose"), 3);
});

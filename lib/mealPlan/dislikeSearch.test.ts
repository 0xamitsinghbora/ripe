import assert from "node:assert/strict";
import { test } from "node:test";
import { dislikeCandidates, searchDislikes } from "./dislikeSearch";

const veg = dislikeCandidates("indian", "IN", "vegetarian");

void test("searching 'chil' offers chilla on its own and each chilla", () => {
  const found = searchDislikes("chil", veg);
  assert.equal(found[0], "Chilla");
  assert.ok(found.includes("Besan Chilla"));
  assert.ok(found.includes("Moong Dal Chilla"));
});

void test("roti on its own comes before the kinds of roti", () => {
  const found = searchDislikes("roti", veg);
  assert.equal(found[0], "Roti");
  assert.ok(found.includes("Jowar Roti"));
});

void test("a vegetarian isn't offered chicken; a non-veg user is", () => {
  assert.deepEqual(searchDislikes("chicken", veg), []);
  const nonVeg = dislikeCandidates("indian", "IN", "none");
  assert.equal(searchDislikes("chicken", nonVeg)[0], "Chicken");
});

void test("an empty search shows nothing", () => {
  assert.deepEqual(searchDislikes("  ", veg), []);
});

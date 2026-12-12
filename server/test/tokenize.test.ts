import assert from "node:assert/strict";
import { test } from "node:test";
import { tokenMatches } from "../src/food/fdc/tokenize";
import { tokenMatchesWithSynonyms } from "../src/food/fdc/synonyms";

test("plurals and short endings match", () => {
  assert.ok(tokenMatches("egg", "eggs"));
  assert.ok(tokenMatches("tomatoes", "tomato"));
  assert.ok(tokenMatches("roast", "roasted"));
});

test("a word inside a longer word doesn't (ISS-026)", () => {
  assert.ok(!tokenMatches("black", "blackberries"));
  assert.ok(!tokenMatches("butter", "buttermilk"));
});

test("whisky finds FDC's whiskey (ISS-026)", () => {
  assert.ok(tokenMatchesWithSynonyms("whisky", "whiskey"));
  assert.ok(tokenMatchesWithSynonyms("scotch", "whiskey"));
});

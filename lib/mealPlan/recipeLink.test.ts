import assert from "node:assert/strict";
import { test } from "node:test";
import { recipeLink, webLink } from "./recipeLink";

test("recipeLink: a plain link, a bare address and shared text", () => {
  assert.equal(recipeLink(" https://example.com/rajma "), "https://example.com/rajma");
  assert.equal(recipeLink("instagram.com/reel/abc"), "https://instagram.com/reel/abc");
  assert.equal(recipeLink("Try this! https://youtu.be/xyz?t=3."), "https://youtu.be/xyz?t=3");
});

test("recipeLink: text with no link", () => {
  assert.equal(recipeLink(""), null);
  assert.equal(recipeLink("2 cups rajma, 1 onion"), null);
  assert.equal(recipeLink("rajma"), null);
});

test("webLink: only an address written out in full", () => {
  assert.equal(webLink("Look at this https://youtu.be/xyz."), "https://youtu.be/xyz");
  assert.equal(webLink("instagram.com/reel/abc"), null);
  assert.equal(webLink("well.done"), null);
  assert.equal(webLink(""), null);
});

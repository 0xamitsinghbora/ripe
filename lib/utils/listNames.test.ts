import assert from "node:assert/strict";
import { it } from "node:test";
import { listNames } from "./listNames";

it("joins names the way people say them", () => {
  assert.equal(listNames([]), "");
  assert.equal(listNames(["knees"]), "knees");
  assert.equal(listNames(["knees", "back"]), "knees and back");
  assert.equal(listNames(["knees", "hips", "back"]), "knees, hips and back");
});

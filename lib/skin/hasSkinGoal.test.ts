import assert from "node:assert/strict";
import { test } from "node:test";
import { hasSkinGoal } from "./hasSkinGoal";

test("returns false when user did not opt into skin goals or take face photos", () => {
  assert.equal(hasSkinGoal(undefined), false);
  assert.equal(hasSkinGoal({ motivations: ["health"], skinConcerns: undefined }), false);
  assert.equal(hasSkinGoal({ motivations: ["strength"], skinConcerns: [] }), false);
});

test("returns true when motivation includes skin, concerns are set, or face photos exist", () => {
  assert.equal(hasSkinGoal({ motivations: ["skin"], skinConcerns: undefined }), true);
  assert.equal(hasSkinGoal({ motivations: ["health"], skinConcerns: ["acne"] }), true);
  assert.equal(hasSkinGoal({ motivations: ["health"], skinConcerns: [] }, 1), true);
});

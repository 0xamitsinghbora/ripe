import assert from "node:assert/strict";
import { test } from "node:test";
import { deletionList, isDeleteConfirmed } from "./deletionList";

const none = { meals: 0, weighIns: 0, workouts: 0, hasPlans: false, photos: 0, inFamily: false };

void test("lists only what is there", () => {
  assert.deepEqual(deletionList(none), ["Your profile, targets and settings"]);
  assert.deepEqual(deletionList({ meals: 1420, weighIns: 1, workouts: 27, hasPlans: true, photos: 3, inFamily: true }), [
    "1,420 logged meals",
    "1 weigh-in",
    "27 workouts and your plans",
    "Your progress photos on this phone",
    "Your profile, targets and settings",
    "You'll leave your family",
  ]);
  assert.ok(deletionList({ ...none, hasPlans: true }).includes("Your plans"));
  assert.ok(deletionList({ ...none, workouts: 1 }).includes("1 workout"));
});

void test("only the exact word unlocks the button", () => {
  assert.equal(isDeleteConfirmed("DELETE"), true);
  assert.equal(isDeleteConfirmed("DELETE "), true);
  assert.equal(isDeleteConfirmed("delete"), false);
  assert.equal(isDeleteConfirmed("DELET"), false);
  assert.equal(isDeleteConfirmed(""), false);
});

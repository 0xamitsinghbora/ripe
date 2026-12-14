import assert from "node:assert/strict";
import { test } from "node:test";
import { recordAsk, shouldAskForReview, type ReviewState } from "./reviewPolicy";

const DAY = 24 * 60 * 60 * 1000;
const fresh: ReviewState = { firstSeenAt: 0, askCount: 0, used: [] };

test("doesn't ask in the first days after install", () => {
  assert.equal(shouldAskForReview(fresh, "streak_7", 2 * DAY), false);
  assert.equal(shouldAskForReview(fresh, "streak_7", 3 * DAY), true);
});

test("each moment asks once, with months between asks, and at most three times", () => {
  const asked = recordAsk(fresh, "streak_7", 10 * DAY);
  assert.equal(shouldAskForReview(asked, "streak_7", 400 * DAY), false, "same trigger twice");
  assert.equal(shouldAskForReview(asked, "goal_reached", 20 * DAY), false, "too soon after the last ask");
  assert.equal(shouldAskForReview(asked, "goal_reached", 131 * DAY), true);
  const maxed: ReviewState = { ...fresh, askCount: 3 };
  assert.equal(shouldAskForReview(maxed, "goal_reached", 1000 * DAY), false);
});

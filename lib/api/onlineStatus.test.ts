import assert from "node:assert/strict";
import { test } from "node:test";
import { isOnline, reportReachable, subscribeToOnline } from "./onlineStatus";

void test("tells listeners only when it changes", () => {
  let calls = 0;
  const stop = subscribeToOnline(() => {
    calls += 1;
  });
  assert.equal(isOnline(), true);
  reportReachable(true);
  assert.equal(calls, 0);
  reportReachable(false);
  reportReachable(false);
  assert.equal(isOnline(), false);
  assert.equal(calls, 1);
  stop();
  reportReachable(true);
  assert.equal(isOnline(), true);
  assert.equal(calls, 1);
});

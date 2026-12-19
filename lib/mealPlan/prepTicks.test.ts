import assert from "node:assert/strict";
import { test } from "node:test";
import { DAY_MS } from "@/shared/math";
import { withPrepTick } from "./prepTicks";

test("withPrepTick: on, off, and old ticks dropped", () => {
  const now = 100 * DAY_MS;
  assert.deepEqual(withPrepTick({}, "a", true, now), { a: now });
  assert.deepEqual(withPrepTick({ a: now }, "a", false, now), {});
  assert.deepEqual(withPrepTick({ old: now - 11 * DAY_MS, b: now - DAY_MS }, "a", true, now), { b: now - DAY_MS, a: now });
});

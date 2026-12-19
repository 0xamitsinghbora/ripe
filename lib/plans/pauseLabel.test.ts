import assert from "node:assert/strict";
import { test } from "node:test";
import { restartLabel } from "./pauseLabel";

test("restartLabel: the weekday within a week, then the date", () => {
  const wednesday = new Date(2025, 0, 15).getTime();
  assert.equal(restartLabel(new Date(2025, 0, 20).getTime(), wednesday), "Monday");
  assert.equal(restartLabel(new Date(2025, 0, 21).getTime(), wednesday), "Tuesday");
  // A week on is the same weekday as today, so it needs its date.
  assert.equal(restartLabel(new Date(2025, 0, 22).getTime(), wednesday), "22 January");
});

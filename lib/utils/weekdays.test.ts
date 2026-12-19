import assert from "node:assert/strict";
import { it } from "node:test";
import { shortWeekdays } from "./weekdays";

it("shortens weekdays", () => {
  assert.equal(shortWeekdays([1, 4]), "Mon, Thu");
  assert.equal(shortWeekdays([]), "");
});

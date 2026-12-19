import assert from "node:assert/strict";
import { test } from "node:test";
import { slotAt } from "./slotAt";

const dinner = (hour: number, status: "done" | "deleted" = "done") => ({
  mealType: "dinner" as const,
  status,
  createdAt: new Date(2026, 11, 1, hour).getTime(),
});

test("slotAt: late at night it's a snack only after dinner", () => {
  const late = new Date(2026, 11, 1, 21, 30);
  assert.equal(slotAt(late, [dinner(20)]), "snack");
  assert.equal(slotAt(late, []), "dinner");
  assert.equal(slotAt(late, [dinner(20, "deleted")]), "dinner");
  assert.equal(slotAt(late, [{ ...dinner(20), createdAt: new Date(2026, 10, 30, 20).getTime() }]), "dinner");
});

test("slotAt: earlier, a second dinner is still dinner", () => {
  assert.equal(slotAt(new Date(2026, 11, 1, 20, 30), [dinner(19)]), "dinner");
  assert.equal(slotAt(new Date(2026, 11, 1, 13), []), "lunch");
});

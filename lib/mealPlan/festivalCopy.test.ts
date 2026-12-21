import assert from "node:assert/strict";
import { test } from "node:test";
import { festivalBanking } from "@/shared/nutrition/festivals";
import { festivalCopy } from "./festivalCopy";

// Thursday 28 October 2027 and the day after.
const feast = [new Date(2027, 9, 28).getTime(), new Date(2027, 9, 29).getTime()];
const copyOn = (today: number, days: number[], base = 2100) =>
  festivalCopy({
    festival: "diwali",
    days,
    today,
    adjustments: festivalBanking({ id: "diwali", base, floor: 1600, today, festivalDays: days }),
  });

test("festivalCopy: says when it is and what moves", () => {
  const copy = copyOn(new Date(2027, 9, 24).getTime(), feast);
  assert.equal(copy.when, "Diwali is on Thursday");
  assert.equal(copy.title, "Make room for it?");
  assert.equal(
    copy.body,
    "100 less on the 4 days before, so Thursday and Friday have 200 extra each. Your month stays on track.",
  );
});

test("festivalCopy: one day before, one festival day", () => {
  const copy = copyOn(new Date(2027, 9, 27).getTime(), feast.slice(0, 1));
  assert.equal(copy.when, "Diwali is tomorrow");
  assert.equal(copy.body, "100 less on the day before, so Thursday has 100 extra. Your month stays on track.");
});

test("festivalCopy: nothing to move at the calorie floor", () => {
  const copy = copyOn(new Date(2027, 9, 24).getTime(), feast, 1600);
  assert.equal(copy.title, "Enjoy it");
  assert.ok(!copy.body.includes("less on"));
});

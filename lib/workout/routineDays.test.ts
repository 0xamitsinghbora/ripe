import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { routineFor, scheduledDays } from "./routineDays";

// Wed 15 Jan 2025, local noon.
const WED = new Date(2025, 0, 15, 12).getTime();
const routine = (id: string, weekdays?: number[]) => ({ id, title: id, exercises: [], weekdays });

describe("routineDays", () => {
  it("joins the days of every routine", () => {
    assert.deepEqual(scheduledDays([routine("a", [4, 1]), routine("b", [1]), routine("c")]), [1, 4]);
    assert.equal(scheduledDays([routine("c")]), undefined);
  });
  it("finds today's, the one still to do first", () => {
    const list = [routine("a", [3]), routine("b", [3]), routine("c", [4])];
    assert.equal(routineFor(list, WED, [])?.routine.id, "a");
    assert.equal(routineFor(list, WED, [{ routineId: "a", startTime: WED }])?.routine.id, "b");
    assert.deepEqual(routineFor([list[0]], WED, [{ routineId: "a", startTime: WED }])?.done, true);
    assert.equal(routineFor([list[2]], WED, []), undefined);
  });
});

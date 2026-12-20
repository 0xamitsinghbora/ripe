import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { LOG_USUAL_ACTION, OTHER_MEAL_ACTION, UNDO_LOG_ACTION } from "./actions";
import { readMealTap } from "./usualTap";

const response = (actionIdentifier: string, content: object) => ({
  actionIdentifier,
  notification: { date: 1_700_000_000_000, request: { identifier: "meal:lunch", content } },
});

describe("readMealTap", () => {
  it("reads data sent as an object", () => {
    assert.deepEqual(readMealTap(response(LOG_USUAL_ACTION, { data: { mealId: "m1", slot: "lunch" } })), {
      action: LOG_USUAL_ACTION,
      key: "meal:lunch@1700000000000",
      identifier: "meal:lunch",
      mealId: "m1",
      slot: "lunch",
    });
  });

  it("reads data sent as JSON text, as a closed app gets it", () => {
    const tap = readMealTap(response(UNDO_LOG_ACTION, { dataString: '{"mealId":"m2","slot":"dinner"}' }));
    assert.deepEqual([tap?.mealId, tap?.action], ["m2", UNDO_LOG_ACTION]);
  });

  it("falls back to the object when the text isn't JSON", () => {
    assert.equal(readMealTap(response(LOG_USUAL_ACTION, { dataString: "{", data: { mealId: "m3" } }))?.mealId, "m3");
  });

  it("ignores other buttons, arrivals and missing meals", () => {
    assert.equal(readMealTap(response(OTHER_MEAL_ACTION, { data: { mealId: "m1" } })), null);
    assert.equal(readMealTap(response(LOG_USUAL_ACTION, { data: {} })), null);
    assert.equal(readMealTap({ notification: null, data: {} }), null);
    assert.equal(readMealTap(undefined), null);
  });
});

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { classifyCapture, type Capture } from "./classifyCapture";

const cases: [string, Capture][] = [
  // Questions
  ["What should I eat tonight", { kind: "question", text: "What should I eat tonight" }],
  ["paneer or chicken?", { kind: "question", text: "paneer or chicken?" }],
  ["is dal high in protein", { kind: "question", text: "is dal high in protein" }],
  ["HOW many reps", { kind: "question", text: "HOW many reps" }],
  // Said to the coach without a question mark
  ["I want to lose weight", { kind: "question", text: "I want to lose weight" }],
  ["my knee hurts after 3 sets", { kind: "question", text: "my knee hurts after 3 sets" }],
  // An order to log
  ["can you add 2 eggs?", { kind: "meal", text: "2 eggs" }],
  ["log 500 ml water", { kind: "water", ml: 500 }],
  ["can of tuna", { kind: "meal", text: "can of tuna" }],
  // A word that only starts like a question word
  ["cantaloupe slice", { kind: "meal", text: "cantaloupe slice" }],
  ["island salad", { kind: "meal", text: "island salad" }],
  // Weight
  ["weight 77.4", { kind: "weight", kg: 77.4 }],
  ["77.4 kg", { kind: "weight", kg: 77.4 }],
  ["77,4kg", { kind: "weight", kg: 77.4 }],
  ["I weigh 77", { kind: "weight", kg: 77 }],
  ["my weight is 80 kg", { kind: "weight", kg: 80 }],
  ["170 lbs", { kind: "weight", kg: 77.11 }],
  // Not a person's weight
  ["2 kg", { kind: "meal", text: "2 kg" }],
  ["1 kg chicken", { kind: "meal", text: "1 kg chicken" }],
  // Water
  ["water 500", { kind: "water", ml: 500 }],
  ["2 glasses of water", { kind: "water", ml: 500 }],
  ["a glass of water", { kind: "water", ml: 250 }],
  ["1.5 l water", { kind: "water", ml: 1500 }],
  ["water 2", { kind: "water", ml: 500 }],
  ["2 glass pani", { kind: "water", ml: 500 }],
  ["watermelon 200 g", { kind: "meal", text: "watermelon 200 g" }],
  ["water 90000", { kind: "meal", text: "water 90000" }],
  // Period
  ["period", { kind: "period" }],
  ["log period", { kind: "period" }],
  ["my period started", { kind: "period" }],
  ["got my period today", { kind: "period" }],
  ["on my period", { kind: "period" }],
  ["period started", { kind: "period" }],
  ["is my period late?", { kind: "question", text: "is my period late?" }],
  ["peri peri chicken", { kind: "meal", text: "peri peri chicken" }],
  // Sets
  ["bench 3 × 8 at 50 kg", { kind: "set", text: "bench 3 × 8 at 50 kg" }],
  ["squat 5x5 80kg", { kind: "set", text: "squat 5x5 80kg" }],
  ["3 sets of push ups", { kind: "set", text: "3 sets of push ups" }],
  ["12 reps curls", { kind: "set", text: "12 reps curls" }],
  // Meals
  ["2 rotis and dal", { kind: "meal", text: "2 rotis and dal" }],
  ["2 roti aur dal", { kind: "meal", text: "2 roti aur dal" }],
  ["2x roti", { kind: "meal", text: "2x roti" }],
  ["  poha   with  chai ", { kind: "meal", text: "poha with chai" }],
  // Nothing
  ["", { kind: "empty" }],
  ["   ", { kind: "empty" }],
];

describe("classifyCapture", () => {
  for (const [input, expected] of cases) {
    it(`"${input}" is ${expected.kind}`, () => {
      assert.deepEqual(classifyCapture(input), expected);
    });
  }

  it("reads a number with no unit in the user's own unit", () => {
    assert.deepEqual(classifyCapture("weight 170", "lbs"), { kind: "weight", kg: 77.11 });
    assert.deepEqual(classifyCapture("weight 77 kg", "lbs"), { kind: "weight", kg: 77 });
  });
});

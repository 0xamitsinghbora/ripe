import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readCoachAnswer } from "../src/ai/coachAnswer";

describe("readCoachAnswer", () => {
  it("keeps the answer and up to 3 clean follow-ups", () => {
    const result = readCoachAnswer(
      {
        answer: "  Add **2 eggs** to dinner. ",
        followUps: ["What else has protein?", " what else  has protein? ", "", 4, "Can I swap dinner?", "How much water?", "One more?"],
      },
      "How do I hit protein?",
    );
    assert.deepEqual(result, {
      answer: "Add **2 eggs** to dinner.",
      followUps: ["What else has protein?", "Can I swap dinner?", "How much water?"],
    });
  });

  it("drops follow-ups that repeat the question or are too long", () => {
    const result = readCoachAnswer(
      { answer: "Yes.", followUps: ["How do I hit protein", "x".repeat(61)] },
      "How do I hit protein?",
    );
    assert.deepEqual(result, { answer: "Yes." });
  });

  it("returns null without an answer", () => {
    assert.equal(readCoachAnswer({ answer: "  " }, "q"), null);
    assert.equal(readCoachAnswer(null, "q"), null);
    assert.equal(readCoachAnswer("text", "q"), null);
  });
});

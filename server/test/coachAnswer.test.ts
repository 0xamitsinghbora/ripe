import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readCoachAnswer } from "../src/ai/coachAnswer";
import { coachPrompt } from "../src/ai/prompts";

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

describe("coach skin disclaimer scoping (ISSUE-0081)", () => {
  const persona = { name: "Riya", title: "Coach" };
  const context = {
    now: { time: "10:00", weekday: "Tuesday" },
    profile: { sex: "female" as const, skinConcerns: ["acne" as const, "dull" as const], conditions: ["pcos"] },
    today: { logged: [] },
  };

  it("omits per-turn skin directive on unrelated period or craving questions", () => {
    const cramps = coachPrompt({
      question: "I have period cramps and heavy flow today, should I work out?",
      history: [],
      persona,
      context,
    });
    assert.doesNotMatch(cramps, /- Skin concerns \(/);
    assert.match(cramps, /Do NOT add skin disclaimers/i);

    const craving = coachPrompt({
      question: "I'm craving chocolate because of PCOS and my period, what can I eat?",
      history: [],
      persona,
      context,
    });
    assert.doesNotMatch(craving, /- Skin concerns \(/);
  });

  it("includes skin guidance when the question asks about skin or acne", () => {
    const acne = coachPrompt({
      question: "What foods can help with my acne breakouts?",
      history: [],
      persona,
      context,
    });
    assert.match(acne, /- Skin concerns \(acne, dull\)/);
  });
});

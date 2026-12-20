import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { wantsPause } from "./wantsPause";

describe("wantsPause", () => {
  for (const text of [
    "Pause my plan",
    "can I take a break for a week?",
    "I’m really sick today",
    "I'm feeling unwell, what should I eat?",
    "I have a fever",
    "We're travelling next week",
    "I am on vacation until Monday",
  ]) {
    it(`offers it for "${text}"`, () => {
      assert.equal(wantsPause(text), true);
    });
  }

  for (const text of [
    "",
    "What should I eat tonight?",
    "I'm so sick of dal",
    "How long should I pause between sets?",
    "Should I pause at the bottom of a squat?",
    "What is a good breakfast?",
  ]) {
    it(`doesn't for "${text}"`, () => {
      assert.equal(wantsPause(text), false);
    });
  }
});

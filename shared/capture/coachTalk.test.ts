import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isCoachTalk, loggedByOrder } from "./coachTalk";

const COACH = [
  "I want to lose weight",
  "suggest a high protein dinner",
  "my knee hurts",
  "tell me about creatine",
  "i am feeling tired today",
  "I’m always hungry at night",
  "hello",
  "hi coach",
  "Thanks!",
  "do i need more protein",
  "whats a good breakfast",
  "can I eat rice at night",
  "give me a workout plan",
  "need help with sleep",
  "not losing weight",
  "best food for muscle gain",
  "kya khau dinner me",
  "dinner me kya khana chahiye",
  "क्या मैं चावल खा सकता हूँ",
  "poha or upma?",
];

const FOOD = [
  "",
  "2 rotis and dal",
  "can of tuna",
  "i had 2 rotis and dal",
  "i'm having poha",
  "my protein shake",
  "island salad",
  "doughnut",
  "whole wheat bread",
  "isabgol",
  "high protein bread",
  "okra fry",
  "hide and seek biscuits",
  "log 2 eggs",
  "can you add a banana?",
  "100g paneer",
];

describe("isCoachTalk", () => {
  for (const text of COACH) it(`"${text}" is for the coach`, () => { assert.equal(isCoachTalk(text), true); });
  for (const text of FOOD) it(`"${text}" is not`, () => { assert.equal(isCoachTalk(text), false); });
});

describe("loggedByOrder", () => {
  it("keeps only the food", () => {
    assert.equal(loggedByOrder("can you add a banana?"), "a banana");
    assert.equal(loggedByOrder("i want to log 2 eggs"), "2 eggs");
  });
  it("is null when nothing is ordered", () => {
    assert.equal(loggedByOrder("2 eggs"), null);
    assert.equal(loggedByOrder("add more protein to my diet"), null);
  });
});

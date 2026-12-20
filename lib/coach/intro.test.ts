import assert from "node:assert/strict";
import { test } from "node:test";
import type { ProfileData } from "@/shared/domain";
import { coachIntro, firstNameOf } from "./intro";

const data = { motivations: ["family", "health"] } as unknown as ProfileData;
const at = (hour: number) => new Date(2026, 11, 20, hour);
const plain = (text: string) => text.replace(/\u00A0/g, " ");

test("firstNameOf: a real first name only, never the start of an email", () => {
  assert.equal(firstNameOf({ name: "Asha Rao", email: "asha.rao@example.com" }), "Asha");
  assert.equal(firstNameOf({ name: "आशा राव", email: "a@example.com" }), "आशा");
  assert.equal(firstNameOf({ name: "asha.rao", email: "asha.rao@example.com" }), undefined);
  assert.equal(firstNameOf({ name: "asha", email: "asha@example.com" }), undefined);
  assert.equal(firstNameOf({ name: "user123", email: "a@example.com" }), undefined);
  assert.equal(firstNameOf({ name: "User", email: "a@example.com" }), undefined);
  assert.equal(firstNameOf({}), undefined);
  assert.equal(firstNameOf(null), undefined);
});

test("coachIntro: greets by name, with today and the reason", () => {
  const text = coachIntro(data, {
    coach: "Meera",
    tone: "balanced",
    now: at(15),
    firstName: "Asha",
    day: { mealCount: 2, kcalLeft: 1354.2, proteinLeft: 58 },
  });
  assert.equal(
    plain(text),
    "Good afternoon, Asha. I'm Meera, your coach. You have 1,354 kcal and 58 g of protein left today. You said this is for your family, and I'll keep that in mind. Ask me anything about food, training or your day.",
  );
});

test("coachIntro: today's line for an empty day, protein done and calories done", () => {
  const line = (mealCount: number, kcalLeft: number, proteinLeft: number) =>
    plain(coachIntro({} as ProfileData, { coach: "Meera", tone: "direct", day: { mealCount, kcalLeft, proteinLeft } }));
  assert.equal(line(0, 1800, 90), "I'm Meera, your coach. Nothing is logged yet today. What's next?");
  assert.match(line(2, 300, -4), /You have 300 kcal left today, and your protein is done\./);
  assert.match(line(3, -50, 10), /You've had your calories for today\./);
});

test("coachIntro: late at night it says good evening, not goodbye", () => {
  assert.match(coachIntro(data, { coach: "Meera", tone: "gentle", now: at(22) }), /^Good evening\. /);
});

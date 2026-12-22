import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { tryCoachTemplate } from "../src/ai/coachTemplates";

const baseContext = {
  now: { time: "16:00", weekday: "Wednesday" },
  profile: { sex: "male" as const, diet: "vegetarian", allergies: ["peanut"] },
  targets: { kcal: 2100, proteinG: 130, carbsG: 230, fatG: 65, waterMl: 3000 },
  today: { eaten: { kcal: 1100, proteinG: 65, carbsG: 120, fatG: 35 }, waterMl: 1800, logged: ["Dal rice"] },
  plan: [
    { slot: "Dinner", name: "Paneer Bhurji & Roti", kcal: 550, proteinG: 32, status: "ahead" as const },
  ],
};

describe("tryCoachTemplate", () => {
  test("short-circuits off-topic trivia and TDEE recalibration FAQ without calling Gemini", () => {
    const offTopic = tryCoachTemplate({
      question: "Explain Python decorators for my homework",
      persona: { name: "Arjun", title: "Strength Guru" },
      context: baseContext,
    });
    assert.ok(offTopic);
    assert.match(offTopic, /nutrition, training, and personal wellness/i);

    const faq = tryCoachTemplate({
      question: "Why didn't my calories update after today's check-in?",
      persona: { name: "Arjun", title: "Strength Guru" },
      context: baseContext,
    });
    assert.ok(faq);
    assert.match(faq, /14 days/i);
  });

  test("answers hydration and daily protein gaps deterministically from context", () => {
    const water = tryCoachTemplate({
      question: "Did I drink enough water today?",
      persona: { name: "Arjun", title: "Strength Guru" },
      context: baseContext,
    });
    assert.ok(water);
    assert.match(water, /1,200 ml left/);

    const freeDaily = tryCoachTemplate(
      {
        question: "How do I hit protein today?",
        persona: { name: "Arjun", title: "Strength Guru", tone: "direct" },
        context: baseContext,
      },
      { allowDailySummary: true },
    );
    assert.ok(freeDaily);
    assert.match(freeDaily, /65 g left out of 130 g/);
    assert.match(freeDaily, /Paneer Bhurji/);
  });

  test("leaves every other question to the model, free tier included", () => {
    const ask = (question: string) =>
      tryCoachTemplate({ question, persona: { name: "Arjun", title: "Strength Guru" }, context: baseContext }, { allowDailySummary: true });
    for (const question of ["my knee hurts", "how do I squat", "why can't I sleep tonight", "is whey protein safe"]) {
      assert.equal(ask(question), null, question);
    }
    for (const question of ["What should I eat for dinner?", "Am I on track today?", "how many calories are left"]) {
      assert.ok(ask(question), question);
    }
  });

  test("reassures on period and sodium water-weight jumps deterministically (ISSUE-0087)", () => {
    const periodJump = tryCoachTemplate({
      question: "My weight jumped 1.5 kg right before my period, am I gaining fat?",
      persona: { name: "Riya", title: "Coach" },
      context: { ...baseContext, profile: { sex: "female" } },
    });
    assert.ok(periodJump);
    assert.match(periodJump, /water retention/i);

    const sodiumJump = tryCoachTemplate({
      question: "Scale jumped after a salty restaurant meal, is it fat?",
      persona: { name: "Arjun", title: "Coach" },
      context: baseContext,
    });
    assert.ok(sodiumJump);
    assert.match(sodiumJump, /temporary water weight/i);
  });
});

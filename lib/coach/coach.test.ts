import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import type { ProfileData } from "@/shared/domain";
import { buildCoachNudges, type NudgeFacts } from "./buildNudges";
import { coachPersona } from "./persona";

const base = {
  sex: "male",
  birthDate: Date.UTC(1995, 4, 1),
  height: 175,
  weight: 86,
  goal: "lose",
  targetWeight: 78,
  measurementSystem: "metric",
  activityLevel: "lightly_active",
  weightChangeRate: 0.5,
} as unknown as ProfileData;

void test("an Indian user gets a regional name and a plain title, and the same profile always gets the same coach", () => {
  const p = coachPersona({ ...base, country: "IN", indianRegion: "south", goalOption: "muscular" });
  assert.ok(["Karthik", "Divya", "Arvind", "Lakshmi", "Pranav", "Kavya"].includes(p.name), p.name);
  assert.equal(p.title, "strength coach");
  assert.equal(p.initial, p.name[0]);
  assert.deepEqual(coachPersona({ ...base, country: "IN", indianRegion: "south", goalOption: "muscular" }), p);
});

void test("every coach portrait uses the unified Indian digital twin matched to gender", () => {
  const portraitsDir = path.resolve(process.cwd(), "assets/images/coaches");
  const goals: ProfileData["goalOption"][] = ["muscular", "slim", "stay"];

  for (const sex of ["male", "female"] as const) {
    const seen = new Set<string>();
    for (const goalOption of goals) {
      const p = coachPersona({ ...base, sex, country: "IN", goalOption });
      assert.equal(p.gender, sex);
      assert.equal(p.region, "south_asian");
      assert.equal(p.portrait, `south_asian_${sex}`);
      assert.ok(fs.existsSync(path.join(portraitsDir, `${p.portrait}.jpg`)), `Missing portrait asset: ${p.portrait}.jpg`);
      seen.add(p.portrait);
    }
    assert.equal(seen.size, 1, `Expected 1 unified portrait type across goals for ${sex}`);
  }
  const fallback = coachPersona(undefined);
  assert.equal(fallback.portrait, "south_asian_female");
  assert.ok(fs.existsSync(path.join(portraitsDir, `${fallback.portrait}.jpg`)));
});

void test("personalized intro, tags, tone, and suggestions adapt to what we know about the user", () => {
  const ramzan = coachPersona(
    { ...base, sex: "female", country: "AE", ramzanMode: true, mealCooks: { lunch: "tiffin" } },
    { tone: "direct", now: new Date(2026, 11, 13, 20) }
  );
  assert.equal(ramzan.tone, "direct");
  assert.match(ramzan.intro, /Good evening\./);
  assert.match(ramzan.intro, /Sehri, Iftar/);
  assert.ok(ramzan.tags.includes("Ramzan rhythm"));
  assert.ok(ramzan.tags.includes("Tiffin service"));
  assert.equal(ramzan.suggestions[0]?.id, "ramzan");
  assert.ok(ramzan.suggestions.some((s) => s.id === "messTiffin"));

  const steps = coachPersona(
    { ...base, sex: "female", country: "IN", weeklyWorkouts: "0", lifestyleConditions: ["pcos"] },
    { tone: "gentle", now: new Date(2026, 11, 13, 9) }
  );
  assert.equal(steps.tone, "gentle");
  assert.match(steps.intro, /no gym pressure/);
  assert.ok(steps.tags.includes("Diet & daily steps"));
  assert.ok(steps.suggestions.some((s) => s.id === "steadyEnergy"));
  assert.ok(steps.suggestions.some((s) => s.id === "stepsDay"));
});

const facts = (over: Partial<NudgeFacts> = {}): NudgeFacts => ({
  hour: 19,
  prepTonight: ["Soak rajma"],
  next: { slot: "Dinner", name: "Tawa Fish with Rice", day: "0", index: 3 },
  loggedCount: 2,
  protein: { eaten: 40, target: 100 },
  water: { ml: 3000, targetMl: 3600, text: "3", targetText: "3.6 L" },
  weighedAt: Date.UTC(2026, 11, 12),
  now: Date.UTC(2026, 11, 13),
  ...over,
});

void test("evening nudges: prep for tomorrow first, then the next meal, then protein", () => {
  const ids = buildCoachNudges(facts()).map((n) => n.id);
  assert.deepEqual(ids, ["prep", "meal:Dinner", "protein"]);
  const protein = buildCoachNudges(facts()).find((n) => n.id === "protein");
  assert.ok(protein?.action && "ask" in protein.action && protein.action.ask.includes("60 g short"));
});

void test("prep waits for the evening; an empty log and low water speak up by day", () => {
  const ids = buildCoachNudges(facts({ hour: 14, loggedCount: 0, water: { ml: 500, targetMl: 3600, text: "0.5", targetText: "3.6 L" } })).map((n) => n.id);
  assert.deepEqual(ids, ["log", "meal:Dinner", "water"]);
});

void test("a weigh-in older than a week is due", () => {
  const ids = buildCoachNudges(facts({ weighedAt: Date.UTC(2026, 11, 1) })).map((n) => n.id);
  assert.ok(ids.includes("weigh"));
});

void test("weigh-in prompt is suppressed right after onboarding and during period water days", () => {
  const dayOne = buildCoachNudges(facts({ weighedAt: undefined, startedAt: Date.UTC(2026, 11, 13) })).map((n) => n.id);
  assert.equal(dayOne.includes("weigh"), false);

  const onPeriod = buildCoachNudges(
    facts({ weighedAt: Date.UTC(2026, 11, 1), periodDay: 1, hidesWeighIn: true }),
  );
  assert.equal(onPeriod.some((n) => n.id === "weigh"), false);
  assert.equal(onPeriod.some((n) => n.id === "period" && n.title === "Period · Day 1"), true);
});

void test("clearSkin coach suggestion appears only for acne, oily or dull skin", () => {
  for (const concern of ["acne", "oily", "dull"] as const) {
    const p = coachPersona({ ...base, skinConcerns: [concern] });
    assert.ok(
      p.suggestions.some((s) => s.id === "clearSkin" && s.label === "What can I eat this week for clearer skin?"),
      `Expected clearSkin suggestion for ${concern}`,
    );
  }
  for (const concern of ["dry", "pigmentation", "sensitive"] as const) {
    const p = coachPersona({ ...base, skinConcerns: [concern] });
    assert.equal(
      p.suggestions.some((s) => s.id === "clearSkin"),
      false,
      `Did not expect clearSkin suggestion for ${concern}`,
    );
  }
  assert.equal(coachPersona({ ...base, skinConcerns: [] }).suggestions.some((s) => s.id === "clearSkin"), false);
  assert.equal(coachPersona({ ...base }).suggestions.some((s) => s.id === "clearSkin"), false);
});

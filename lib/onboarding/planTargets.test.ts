import assert from "node:assert/strict";
import { test } from "node:test";
import { answeredPerson, planTargets } from "./planTargets";

const NOW = Date.UTC(2026, 5, 1);

const answers = {
  measurementSystem: "metric",
  sex: "male",
  birthDate: Date.UTC(1996, 0, 1),
  activityLevel: "moderately_active",
  goal: "lose",
  weightChangeRate: 0.5,
  weight: 82,
  targetWeight: 73,
  height: 1.75,
} as Parameters<typeof planTargets>[0];

test("planTargets: losing sits below what the body uses", () => {
  const { detail, maintenance } = planTargets(answers, NOW);
  assert.ok(maintenance > 2000 && maintenance < 3500);
  assert.ok(detail.targets.calories < maintenance);
  assert.ok(detail.targets.protein > 0);
});

test("planTargets: a changed answer changes the numbers", () => {
  const heavier = planTargets({ ...answers, weight: 100 }, NOW);
  assert.ok(heavier.maintenance > planTargets(answers, NOW).maintenance);
});

test("planTargets: works before every question is answered", () => {
  const { sex: _sex, activityLevel: _activity, goal: _goal, ...partial } = answers;
  const { detail, maintenance } = planTargets(partial, NOW);
  assert.ok(Number.isFinite(maintenance) && Number.isFinite(detail.targets.calories));
});

test("answeredPerson: fills only what is missing", () => {
  assert.equal(answeredPerson(answers).sex, "male");
  const person = answeredPerson({ ...answers, sex: undefined, goal: undefined });
  assert.equal(person.sex, "male");
  assert.equal(person.goal, "maintain");
  assert.equal(person.weight, 82);
});

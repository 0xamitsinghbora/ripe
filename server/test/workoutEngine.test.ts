import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";
import type { WorkoutPlanRequest } from "../../shared/api";
import { EXERCISE_CATALOG } from "../../lib/workout/workoutCatalog";
import { EXERCISE_LIBRARY, PATTERNS } from "../src/plans/engine/exerciseLibrary";
import { hash32, mulberry32, stableStringify, weightedPick } from "../src/plans/engine/random";
import { generateRulesWorkoutPlan, normalizeWorkoutRequest } from "../src/plans/engine/workoutEngine";

const byName = new Map(EXERCISE_LIBRARY.map((ex) => [ex.name, ex]));
const exercisesOf = (request: WorkoutPlanRequest) =>
  generateRulesWorkoutPlan(request).plan.days.map((d) => d.exercises.map((e) => byName.get(e.name)!));

describe("seeded randomness", () => {
  test("the same seed gives the same sequence", () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    for (let i = 0; i < 20; i++) assert.equal(a(), b());
    assert.notEqual(mulberry32(1)(), mulberry32(2)());
  });

  test("hashing ignores key order", () => {
    assert.equal(hash32(stableStringify({ a: 1, b: [2, 3] })), hash32(stableStringify({ b: [2, 3], a: 1 })));
  });

  test("weightedPick never picks a zero weight", () => {
    const rng = mulberry32(7);
    for (let i = 0; i < 50; i++) assert.equal(weightedPick(rng, ["x", "y"], [0, 1]), "y");
  });

  test("nothing under plans/ calls Math.random", () => {
    const walk = (dir: string): string[] =>
      readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : [join(dir, f)]));
    for (const file of walk(join(import.meta.dirname, "../src/plans"))) {
      assert.ok(!readFileSync(file, "utf8").includes("Math.random("), `${file} calls Math.random`);
    }
  });
});

describe("exercise library", () => {
  test("ids are unique and every entry has a cue", () => {
    assert.equal(new Set(EXERCISE_LIBRARY.map((e) => e.id)).size, EXERCISE_LIBRARY.length);
    assert.equal(new Set(EXERCISE_LIBRARY.map((e) => e.name)).size, EXERCISE_LIBRARY.length);
    for (const ex of EXERCISE_LIBRARY) assert.ok(ex.cue.length > 0, ex.id);
  });

  test("every pattern has a beginner bodyweight option", () => {
    for (const pattern of PATTERNS) {
      const ok = EXERCISE_LIBRARY.some(
        (e) => e.pattern === pattern && e.minLevel === "beginner" && e.equipment.every((q) => q === "bodyweight")
      );
      assert.ok(ok, pattern);
    }
  });

  test("catalog ids match the app's exercise catalog, name included", () => {
    const catalog = new Map(EXERCISE_CATALOG.map((e) => [e.id, e.name]));
    for (const ex of EXERCISE_LIBRARY.filter((e) => e.id.startsWith("ex-"))) {
      assert.equal(catalog.get(ex.id), ex.name, ex.id);
    }
  });
});

describe("rules workout engine", () => {
  test("the same request always gives the same plan; a new variant gives another", () => {
    const request: WorkoutPlanRequest = { daysPerWeek: 4, fitnessLevel: "intermediate", focus: "hypertrophy" };
    assert.deepEqual(generateRulesWorkoutPlan(request), generateRulesWorkoutPlan(request));
    assert.notDeepEqual(
      generateRulesWorkoutPlan(request).plan.days,
      generateRulesWorkoutPlan({ ...request, variant: 1 }).plan.days
    );
  });

  test("every case in the matrix meets every invariant", () => {
    const kits: (WorkoutPlanRequest["equipment"] | undefined)[] = [undefined, ["dumbbell", "bodyweight"], ["bodyweight"]];
    const styles: Partial<WorkoutPlanRequest>[] = [
      { focus: "strength" },
      { focus: "hypertrophy" },
      { focus: "fitness" },
      { goal: "fat_loss" },
    ];
    for (let days = 1; days <= 7; days++) {
      for (const fitnessLevel of ["beginner", "intermediate", "advanced"] as const) {
        for (const style of styles) {
          for (const equipment of kits) {
            const request = { daysPerWeek: days, fitnessLevel, equipment, ...style };
            const { plan, violations } = generateRulesWorkoutPlan(request);
            assert.deepEqual(violations, [], JSON.stringify(request));
            assert.equal(plan.days.length, days, JSON.stringify(request));
          }
        }
      }
    }
  });

  test("both upper days of a 4-day plan have a horizontal and a vertical pull", () => {
    const days = exercisesOf({ daysPerWeek: 4, fitnessLevel: "intermediate", sessionMinutes: 90 });
    for (const upper of [days[0]!, days[2]!]) {
      assert.ok(upper.some((e) => e.pattern === "h_pull"));
      assert.ok(upper.some((e) => e.pattern === "v_pull"));
    }
  });

  test("a bodyweight-only plan uses only bodyweight exercises", () => {
    for (const ex of exercisesOf({ daysPerWeek: 5, fitnessLevel: "advanced", equipment: ["bodyweight"] }).flat()) {
      assert.deepEqual(ex.equipment, ["bodyweight"], ex.name);
    }
  });

  test("a beginner gets less weekly volume than an advanced lifter on the same split", () => {
    const totalSets = (level: "beginner" | "advanced") =>
      generateRulesWorkoutPlan({ daysPerWeek: 4, fitnessLevel: level, sessionMinutes: 90 })
        .plan.days.flatMap((d) => d.exercises)
        .reduce((sum, e) => sum + e.sets, 0);
    assert.ok(totalSets("beginner") < totalSets("advanced"));
  });

  test("the profile alone personalises the plan", () => {
    const req = normalizeWorkoutRequest({
      profile: { resistanceTrainingExperience: "advanced", weeklyWorkouts: "6+", goal: "lose" } as WorkoutPlanRequest["profile"],
    });
    assert.equal(req.level, "advanced");
    assert.equal(req.days, 6);
    assert.equal(req.bucket, "fitness");
  });

  test("strength and fat loss plans prescribe differently", () => {
    const first = (request: WorkoutPlanRequest) => generateRulesWorkoutPlan(request).plan.days[0]!.exercises[0]!;
    const strength = first({ daysPerWeek: 3, focus: "strength" });
    const fatLoss = first({ daysPerWeek: 3, focus: "strength", goal: "fat_loss" });
    assert.equal(strength.reps, "4-6");
    assert.ok(strength.restSeconds > fatLoss.restSeconds);
  });

  test("shorter sessions get shorter plans", () => {
    const sets = (sessionMinutes: number) =>
      generateRulesWorkoutPlan({ daysPerWeek: 4, sessionMinutes })
        .plan.days.flatMap((d) => d.exercises)
        .reduce((sum, e) => sum + e.sets, 0);
    assert.ok(sets(30) < sets(75));
  });
});

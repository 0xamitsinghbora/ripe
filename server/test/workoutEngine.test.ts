import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";
import type { WorkoutInjury } from "../../shared/domain";
import type { WorkoutPlanRequest } from "../../shared/api";
import { EXERCISE_CATALOG } from "../../lib/workout/workoutCatalog";
import {
  EXERCISE_LIBRARY,
  FIRST_STEPS,
  NEEDS_PUSH_UP_STRENGTH,
  PATTERNS,
  estimateSubstituteWeightKg,
  getExerciseSubstitutes,
  isExerciseSafeForInjuries,
} from "../../shared/planning/exerciseLibrary";
import { evaluateDeloadTrigger, evaluateDoubleProgression } from "../src/plans/progressionEngine";
import { hash32, mulberry32, stableStringify, weightedPick } from "../../shared/planning/random";
import { parseWorkoutConstraintNote } from "../../shared/planning";
import {
  generateRulesWorkoutPlan,
  trainingWeekdays,
  isPushPullBalanced,
  normalizeWorkoutRequest,
  pushPullSets,
} from "../src/plans/engine/workoutEngine";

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
  test("someone who can't do a push-up gets incline and wall versions, never floor push-ups", () => {
    const byId = new Map(EXERCISE_LIBRARY.map((e) => [e.id, e]));
    const hard = new Set([...NEEDS_PUSH_UP_STRENGTH].map((id) => byId.get(id)!.name));
    const easy = new Set([...FIRST_STEPS].map((id) => byId.get(id)!.name));
    for (const days of [2, 3, 4, 6]) {
      for (const goal of ["lose", "maintain"] as const) {
        const names = (pushups: 0 | 1) =>
          generateRulesWorkoutPlan({
            daysPerWeek: days,
            equipment: ["bodyweight"],
            profile: { goal, pushups, resistanceTrainingExperience: "none" } as WorkoutPlanRequest["profile"],
          }).plan.days.flatMap((d) => d.exercises.map((e) => e.name));
        const start = names(0);
        for (const name of start) assert.ok(!hard.has(name), `${days}d ${goal}: ${name}`);
        assert.ok(start.some((name) => easy.has(name)), `${days}d ${goal}: ${start.join(", ")}`);
        // One push-up band up, the usual moves and none of the first steps.
        for (const name of names(1)) assert.ok(!easy.has(name), `${days}d ${goal} band 1: ${name}`);
      }
    }
  });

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
    for (const upper of [days[0], days[2]]) {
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
    const first = (request: WorkoutPlanRequest) => generateRulesWorkoutPlan(request).plan.days[0].exercises[0];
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

  test("every exercise carries jointStressTags and contraindications", () => {
    for (const ex of EXERCISE_LIBRARY) {
      assert.ok(Array.isArray(ex.jointStressTags), ex.id);
      assert.ok(Array.isArray(ex.contraindications), ex.id);
    }
  });

  test("orthopedic injury filtering hard-excludes contraindicated exercises across plans and swap lists", () => {
    const injuries: WorkoutInjury[] = ["knee_pain", "lower_back_injury"];
    const forbiddenNames = new Set(
      EXERCISE_LIBRARY.filter((ex) => !isExerciseSafeForInjuries(ex, injuries)).map((ex) => ex.name)
    );
    assert.ok(forbiddenNames.has("Barbell Back Squat"));
    assert.ok(forbiddenNames.has("Conventional Deadlift"));
    assert.ok(forbiddenNames.has("Walking Dumbbell Lunges"));

    for (const equipment of [undefined, ["dumbbell", "bodyweight"] as const, ["bodyweight"] as const]) {
      const { plan, violations } = generateRulesWorkoutPlan({
        daysPerWeek: 4,
        fitnessLevel: "intermediate",
        equipment: equipment ? [...equipment] : undefined,
        injuries,
      });
      assert.deepEqual(violations, []);
      for (const day of plan.days) {
        for (const item of day.exercises) {
          assert.ok(!forbiddenNames.has(item.name), `contraindicated exercise leaked: ${item.name}`);
        }
      }
    }
  });

  test("all injury combinations maintain 0 violations and a 1:1 to 1:1.2 push-to-pull ratio", () => {
    const injurySets: WorkoutInjury[][] = [
      ["knee_pain"],
      ["lower_back_injury"],
      ["knee_pain", "lower_back_injury"],
      ["shoulder_impingement"],
      ["wrist_elbow_pain"],
      ["shoulder_impingement", "wrist_elbow_pain"],
      ["knee_pain", "lower_back_injury", "shoulder_impingement", "wrist_elbow_pain"],
    ];
    const kits: (WorkoutPlanRequest["equipment"] | undefined)[] = [undefined, ["dumbbell", "bodyweight"], ["bodyweight"]];
    for (const injuries of injurySets) {
      for (let days = 1; days <= 7; days++) {
        for (const equipment of kits) {
          const { plan, violations } = generateRulesWorkoutPlan({ daysPerWeek: days, equipment, injuries });
          assert.deepEqual(violations, [], JSON.stringify({ injuries, days, equipment }));
          const dayExercises = plan.days.map((d) => ({
            slots: d.exercises.map((e) => ({ ex: byName.get(e.name)!, sets: e.sets })),
          }));
          const ratio = pushPullSets(dayExercises);
          assert.ok(isPushPullBalanced(ratio), `${JSON.stringify({ injuries, days, equipment })} ratio=${JSON.stringify(ratio)}`);
        }
      }
    }
  });

  test("Ramzan mode trims volume ~25% and Senior 60+ excludes plyometrics with 10m warmup", () => {
    const baseline = generateRulesWorkoutPlan({ daysPerWeek: 3, equipment: ["dumbbell", "bodyweight"] }).plan;
    const ramzan = generateRulesWorkoutPlan({
      daysPerWeek: 3,
      equipment: ["dumbbell", "bodyweight"],
      ramzanMode: true,
    }).plan;
    assert.equal(ramzan.ramzanVolumeScale, 0.75);
    const totalSets = (p: typeof baseline) => p.days.reduce((s, d) => s + d.exercises.reduce((a, e) => a + e.sets, 0), 0);
    assert.ok(totalSets(ramzan) < totalSets(baseline), `Ramzan sets ${totalSets(ramzan)} not < baseline ${totalSets(baseline)}`);

    const senior = generateRulesWorkoutPlan({
      daysPerWeek: 3,
      equipment: ["bodyweight"],
      seniorMode: true,
    }).plan;
    assert.equal(senior.warmUpMinutes, 10);
    const names = senior.days.flatMap((d) => d.exercises.map((e) => e.name.toLowerCase()));
    for (const n of names) {
      assert.ok(!n.includes("burpee") && !n.includes("jumping jacks") && !n.includes("pistol squat"), `Unsafe senior move: ${n}`);
    }
  });

  test("Double Progression, Automated Deload trigger & injury/equipment-filtered substitute swap with strength ratios", () => {
    const bump = evaluateDoubleProgression({
      compound: true,
      primary: ["chest"],
      targetRepRange: "8-10",
      sessions: [
        { dateMs: 2000, sets: [{ weightKg: 80, reps: 10, rpe: 8 }, { weightKg: 80, reps: 10, rpe: 8.5 }] },
        { dateMs: 1000, sets: [{ weightKg: 80, reps: 10, rpe: 8 }, { weightKg: 80, reps: 10, rpe: 8 }] },
      ],
    });
    assert.equal(bump.action, "increase_weight");
    assert.equal(bump.nextTargetWeightKg, 82.5);
    assert.equal(bump.nextTargetReps, 8);

    const repAdd = evaluateDoubleProgression({
      compound: true,
      primary: ["quads"],
      targetRepRange: "6-8",
      sessions: [{ dateMs: 2000, sets: [{ weightKg: 100, reps: 6, rpe: 8 }, { weightKg: 100, reps: 6, rpe: 8.5 }] }],
    });
    assert.equal(repAdd.action, "increase_reps");
    assert.equal(repAdd.nextTargetReps, 7);

    const trim = evaluateDoubleProgression({
      compound: true,
      primary: ["quads"],
      targetRepRange: "8-10",
      sessions: [
        { dateMs: 2000, sets: [{ weightKg: 100, reps: 6, rpe: 10 }, { weightKg: 100, reps: 5, rpe: 10 }] },
        { dateMs: 1000, sets: [{ weightKg: 100, reps: 6, rpe: 9.5 }, { weightKg: 100, reps: 6, rpe: 10 }] },
      ],
    });
    assert.equal(trim.action, "trim_load");
    assert.ok(trim.nextTargetWeightKg < 100);

    const now = 10_000_000_000;
    const deload = evaluateDeloadTrigger({
      nowMs: now,
      recentSessions: [
        {
          dateMs: now - 86_400_000,
          exercises: [
            { exerciseName: "Squat", primaryCompound: true, sets: [{ weightKg: 120, reps: 5, rpe: 9.5 }] },
            { exerciseName: "Bench", primaryCompound: true, sets: [{ weightKg: 85, reps: 5, rpe: 9.5 }] },
            { exerciseName: "Row", primaryCompound: true, sets: [{ weightKg: 80, reps: 6, rpe: 9.5 }] },
          ],
        },
        {
          dateMs: now - 3 * 86_400_000,
          exercises: [
            { exerciseName: "Squat", primaryCompound: true, sets: [{ weightKg: 120, reps: 5, rpe: 9.5 }] },
            { exerciseName: "Bench", primaryCompound: true, sets: [{ weightKg: 85, reps: 5, rpe: 9.5 }] },
            { exerciseName: "Row", primaryCompound: true, sets: [{ weightKg: 80, reps: 6, rpe: 9.5 }] },
          ],
        },
      ],
    });
    assert.equal(deload.deloadRecommended, true);
    assert.equal(deload.setScale, 0.6);
    assert.equal(deload.loadScale, 0.9);

    const subs = getExerciseSubstitutes("ex-bench-press", ["dumbbell", "bodyweight"], ["shoulder_impingement"], 100);
    const dbIncline = subs.find((s) => s.id === "ex-incline-db-bench");
    assert.ok(dbIncline);
    assert.equal(dbIncline.suggestedWeightKg, 35);
    assert.equal(estimateSubstituteWeightKg("ex-bench-press", "ex-incline-db-bench", 100), 35);
    assert.ok(subs.every((s) => !s.contraindications.includes("shoulder_impingement")));
  });

  test("constraint parser and mesocycle week 5-6 deload trigger", () => {
    const parsed = parseWorkoutConstraintNote(
      "My lower back hurts today, only have 30 mins, swap Squat",
      "Barbell Back Squat",
    );
    assert.equal(parsed.generatedByModel, false);
    assert.ok(parsed.injuries.includes("lower_back_injury"));
    assert.equal(parsed.sessionMinutes, 30);
    assert.equal(parsed.swapExercise, "Leg Press");
    assert.ok(parsed.formCues.length > 0);
    assert.ok(parsed.summary.length > 0);

    const week5Deload = evaluateDeloadTrigger({
      mesocycleWeek: 5,
      recentSessions: [
        {
          dateMs: Date.now() - 86_400_000,
          exercises: [{ exerciseName: "Squat", sets: [{ weightKg: 80, reps: 8, rpe: 7 }] }],
        },
      ],
    });
    assert.equal(week5Deload.deloadRecommended, true);
    assert.equal(week5Deload.setScale, 0.6);
    assert.equal(week5Deload.loadScale, 0.9);
  });
});

describe("picked training weekdays", () => {
  test("the plan has one day per picked weekday and names them", () => {
    const { plan } = generateRulesWorkoutPlan({ daysPerWeek: 5, trainingWeekdays: [5, 1, 3, 3, 9] });
    assert.equal(plan.days.length, 3);
    assert.deepEqual(plan.weekdays, [1, 3, 5]);
  });

  test("the profile's weekdays are used when the request has none", () => {
    const { plan } = generateRulesWorkoutPlan({
      profile: { trainingWeekdays: [0, 6] } as WorkoutPlanRequest["profile"],
    });
    assert.equal(plan.days.length, 2);
    assert.deepEqual(plan.weekdays, [0, 6]);
  });

  test("without weekdays nothing changes", () => {
    const { plan } = generateRulesWorkoutPlan({ daysPerWeek: 4 });
    assert.equal(plan.days.length, 4);
    assert.equal(plan.weekdays, undefined);
    assert.equal(trainingWeekdays([]), undefined);
    assert.equal(trainingWeekdays([7, -1, 1.5]), undefined);
  });
});

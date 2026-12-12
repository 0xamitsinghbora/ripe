import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { parseLiveSetShorthand, parseVoiceWorkoutTranscript, resolveCanonicalExercise } from "../../shared/planning";
import { fakeAi, makeServer } from "./helpers";

describe("voice workout parser (deterministic & offline)", () => {
  test("parses multi-set messy brain dump with self-corrections and injury notes", () => {
    const res = parseVoiceWorkoutTranscript({
      transcript:
        "Did 3 sets of incline DB at 25 for 10, actually it was 12 reps not 10, left shoulder felt clicky on the last one. Felt tired today, cut session short.",
      preferred_unit: "kg",
      workout_date: "2026-12-11",
    });

    assert.equal(res.workout_date, "2026-12-11");
    assert.equal(res.generatedByModel, false);
    assert.equal(res.exercises.length, 1);
    const ex = res.exercises[0];
    assert.equal(ex.normalized_name, "Incline Dumbbell Press");
    assert.equal(ex.exercise_id, "ex-incline-db-bench");
    assert.equal(ex.sets.length, 3);
    assert.equal(ex.sets[0].weight, 25);
    assert.equal(ex.sets[0].unit, "kg");
    assert.equal(ex.sets[0].reps, 12);
    assert.match(ex.sets[2].notes ?? "", /shoulder felt clicky/i);
    assert.match(res.overall_notes ?? "", /tired/i);
  });

  test("resolves plate math and flags ambiguity", () => {
    const res = parseVoiceWorkoutTranscript({
      transcript: "Squats 2 plates for 5 reps at RPE 8",
      preferred_unit: "kg",
      workout_date: "2026-12-11",
    });

    assert.equal(res.exercises.length, 1);
    assert.equal(res.exercises[0].normalized_name, "Barbell Back Squat");
    assert.equal(res.exercises[0].sets[0].weight, 100);
    assert.equal(res.exercises[0].sets[0].reps, 5);
    assert.equal(res.exercises[0].sets[0].rpe, 8);
    assert.ok(res.ambiguities.some((a) => a.includes("100kg")));
  });

  test("merges warmup and working sets for the same exercise and honors learned aliases", () => {
    const resolved = resolveCanonicalExercise("my chest machine", {
      exerciseAliases: { "my chest machine": "Machine Chest Press" },
    });
    assert.equal(resolved.name, "Machine Chest Press");
    assert.equal(resolved.id, "machine-chest-press");

    const res = parseVoiceWorkoutTranscript({
      transcript: "Incline DB warmup 15kg for 12 reps then 3 sets at 25kg for 10 reps",
      preferred_unit: "kg",
      workout_date: "2026-12-11",
    });

    assert.equal(res.exercises.length, 1);
    assert.equal(res.exercises[0].sets.length, 4);
    assert.equal(res.exercises[0].sets[0].set_type, "warmup");
    assert.equal(res.exercises[0].sets[0].weight, 15);
    assert.equal(res.exercises[0].sets[1].set_type, "working");
    assert.equal(res.exercises[0].sets[1].weight, 25);
  });

  test("resolves relative weight references from recent exercises", () => {
    const res = parseVoiceWorkoutTranscript({
      transcript: "RDL same weight as last week for 8 reps",
      preferred_unit: "kg",
      recent_exercises: [{ exercise_id: "ex-rdl", name: "Romanian Deadlift (Barbell)", last_weight_kg: 90, last_reps: 8 }],
    });

    assert.equal(res.exercises[0].normalized_name, "Romanian Deadlift (Barbell)");
    assert.equal(res.exercises[0].sets[0].weight, 90);
    assert.equal(res.exercises[0].sets[0].reps, 8);
  });

  test("Phase 2 live shorthand parses 3-4 word mumbles", () => {
    const s1 = parseLiveSetShorthand("incline, 25, 10, 8", { preferredUnit: "kg" });
    assert.ok(s1);
    assert.equal(s1.exerciseName, "Incline Dumbbell Press");
    assert.equal(s1.weight, 25);
    assert.equal(s1.reps, 10);
    assert.equal(s1.rpe, 8);

    const s2 = parseLiveSetShorthand("same weight 12 reps", {
      preferredUnit: "kg",
      activeExerciseName: "Barbell Bench Press",
      activeLastWeightInUnit: 80,
    });
    assert.ok(s2);
    assert.equal(s2.exerciseName, "Barbell Bench Press");
    assert.equal(s2.weight, 80);
    assert.equal(s2.reps, 12);
  });
});

describe("POST /v1/workout/voice/parse", () => {
  test("uses Gemini JSON output for Pro/freeForAll users and resolves canonical exercise ids", async () => {
    const ai = fakeAi([
      {
        workout_date: "2026-12-11",
        workout_title: "Upper Push",
        overall_notes: "Felt tired today, cut session 10 mins short.",
        exercises: [
          {
            raw_name: "incline DB",
            normalized_name: "Incline Dumbbell Press",
            sets: [
              { set_number: 1, set_type: "warmup", weight: 15, unit: "kg", reps: 12, rpe: null, notes: null },
              {
                set_number: 2,
                set_type: "working",
                weight: 25,
                unit: "kg",
                reps: 10,
                rpe: 8,
                notes: "Left shoulder felt slightly tight",
              },
            ],
          },
        ],
        ambiguities: ["User mentioned '2 plates' on squats; assumed 100kg based on standard 20kg bar + 2x20kg per side."],
      },
    ]);

    const server = await makeServer(ai, { freeForAll: true });
    const { tokens } = await server.guest();

    const res = await server.call("POST", "/v1/workout/voice/parse", {
      token: tokens.accessToken,
      body: {
        transcript: "Warmup incline DB 15 for 12 then working 25 for 10 RPE 8, left shoulder felt tight",
        preferred_unit: "kg",
        workout_date: "2026-12-11",
      },
    });

    assert.equal(res.status, 200, JSON.stringify(res.json));
    assert.equal(res.json.generatedByModel, true);
    assert.equal(res.json.exercises[0].exercise_id, "ex-incline-db-bench");
    assert.equal(res.json.exercises[0].muscle_group, "Chest");
    assert.equal(res.json.exercises[0].sets[1].notes, "Left shoulder felt slightly tight");
    assert.equal(ai.prompts.length, 1);
    await server.close();
  });

  test("falls back to deterministic parser for unpaid users when FREE_FOR_ALL=false or when model fails", async () => {
    const server = await makeServer(fakeAi(), { freeForAll: false });
    const freeUser = await server.guest();
    const proUser = await server.guest();
    server.entitlements.set(proUser.account.id, {
      expiresAt: new Date(Date.now() + 60_000),
      periodType: "normal",
      productId: "ripe_pro:monthly",
      willRenew: true,
    });
    await server.call("POST", "/v1/subscription/refresh", { token: proUser.tokens.accessToken });

    const freeRes = await server.call("POST", "/v1/workout/voice/parse", {
      token: freeUser.tokens.accessToken,
      body: {
        transcript: "3 sets of RDL at 80kg for 8 reps",
        preferred_unit: "kg",
      },
    });
    assert.equal(freeRes.status, 200);
    assert.equal(freeRes.json.generatedByModel, false);
    assert.equal(freeRes.json.exercises[0].normalized_name, "Romanian Deadlift (Barbell)");
    assert.equal(freeRes.json.exercises[0].sets.length, 3);

    // Even when Pro hits an empty/failing fakeAi, endpoint gracefully returns deterministic fallback instead of 503
    const proFallback = await server.call("POST", "/v1/workout/voice/parse", {
      token: proUser.tokens.accessToken,
      body: {
        transcript: "2 sets of bench at 80kg for 5 reps",
        preferred_unit: "kg",
      },
    });
    assert.equal(proFallback.status, 200);
    assert.equal(proFallback.json.generatedByModel, false);
    assert.equal(proFallback.json.exercises[0].normalized_name, "Barbell Bench Press");

    await server.close();
  });

  test("forwards STT alternatives to model prompt and uses them in deterministic fallback", async () => {
    const ai = fakeAi([
      {
        workout_date: "2026-12-11",
        overall_notes: null,
        exercises: [
          {
            raw_name: "bicep curls",
            normalized_name: "Bicep Curl (Dumbbell)",
            exercise_id: "ex-db-curl",
            muscle_group: "Biceps",
            equipment: "Dumbbell",
            sets: [
              { set_number: 1, set_type: "working", weight: 10, unit: "kg", reps: 12, rpe: null, notes: null },
            ],
          },
        ],
        ambiguities: [],
      },
    ]);

    const server = await makeServer(ai, { freeForAll: true });
    const { tokens } = await server.guest();

    const modelRes = await server.call("POST", "/v1/workout/voice/parse", {
      token: tokens.accessToken,
      body: {
        transcript: "3 sides of bicycles of 12 labs",
        alternatives: ["3 sets of bicep curls of 12 reps", "3 sets of bicycles of 12 reps"],
        preferred_unit: "kg",
        workout_date: "2026-12-11",
      },
    });
    assert.equal(modelRes.status, 200, JSON.stringify(modelRes.json));
    assert.equal(modelRes.json.generatedByModel, true);
    assert.ok(ai.prompts[0].includes("3 sets of bicep curls of 12 reps"));

    // Fallback when model fails/is disabled still benefits from STT alternatives.
    const freeServer = await makeServer(fakeAi(), { freeForAll: false });
    const freeUser = await freeServer.guest();
    const fallbackRes = await freeServer.call("POST", "/v1/workout/voice/parse", {
      token: freeUser.tokens.accessToken,
      body: {
        transcript: "something unclear today",
        alternatives: ["3 sets of squat at 100kg for 5 reps"],
        preferred_unit: "kg",
      },
    });
    assert.equal(fallbackRes.status, 200);
    assert.equal(fallbackRes.json.generatedByModel, false);
    assert.equal(fallbackRes.json.exercises[0].normalized_name, "Barbell Back Squat");
    assert.equal(fallbackRes.json.exercises[0].sets.length, 3);

    await server.close();
    await freeServer.close();
  });
});

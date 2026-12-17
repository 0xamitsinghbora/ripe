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
  test("uses deterministic parser first and escalates ambiguous transcripts to Gemini", async () => {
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

    const server = await makeServer(ai);

    // Clean transcript parses deterministically without calling the model.
    const cleanRes = await server.call("POST", "/v1/workout/voice/parse", {
      body: {
        transcript: "2 sets of bench at 80kg for 5 reps",
        preferred_unit: "kg",
        workout_date: "2026-12-11",
      },
    });
    assert.equal(cleanRes.status, 200, JSON.stringify(cleanRes.json));
    assert.equal(cleanRes.json.generatedByModel, false);
    assert.equal(ai.prompts.length, 0);

    // Ambiguous transcript with unparsed exercise/slang escalates to Gemini.
    const res = await server.call("POST", "/v1/workout/voice/parse", {
      body: {
        transcript: "Did some heavy chest press thing with two plates for ten",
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

  test("falls back to deterministic parser when model fails", async () => {
    const server = await makeServer(fakeAi());

    const fallback = await server.call("POST", "/v1/workout/voice/parse", {
      body: {
        transcript: "2 sets of bench at 80kg for 5 reps",
        preferred_unit: "kg",
      },
    });
    assert.equal(fallback.status, 200);
    assert.equal(fallback.json.generatedByModel, false);
    assert.equal(fallback.json.exercises[0].normalized_name, "Barbell Bench Press");
    assert.equal(fallback.json.exercises[0].sets.length, 2);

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

    const server = await makeServer(ai);

    // When primary and alternatives are all garbled, escalates to Gemini with STT alternatives.
    const modelRes = await server.call("POST", "/v1/workout/voice/parse", {
      body: {
        transcript: "3 sides of bicycles of 12 labs",
        alternatives: ["3 sets of weird machines for 12 reps", "3 sets of bicycles of 12 reps"],
        preferred_unit: "kg",
        workout_date: "2026-12-11",
      },
    });
    assert.equal(modelRes.status, 200, JSON.stringify(modelRes.json));
    assert.equal(modelRes.json.generatedByModel, true);
    assert.ok(ai.prompts[0].includes("3 sets of weird machines for 12 reps"));
    assert.equal(ai.prompts.length, 1);

    // Repeat transcript on another date hits cache (0 extra AI calls) and updates workout_date.
    const cachedModelRes = await server.call("POST", "/v1/workout/voice/parse", {
      body: {
        transcript: "  3 sides of bicycles of 12 labs ",
        alternatives: ["3 sets of weird machines for 12 reps", "3 sets of bicycles of 12 reps"],
        preferred_unit: "kg",
        workout_date: "2026-12-17",
      },
    });
    assert.equal(cachedModelRes.status, 200);
    assert.equal(ai.prompts.length, 1);
    assert.equal(cachedModelRes.json.workout_date, "2026-12-17");
    assert.equal(cachedModelRes.json.exercises[0].normalized_name, "Dumbbell Bicep Curl");

    // Fallback when model fails still benefits from STT alternatives.
    const fallbackServer = await makeServer(fakeAi());
    const fallbackRes = await fallbackServer.call("POST", "/v1/workout/voice/parse", {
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
    await fallbackServer.close();
  });
});

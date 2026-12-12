import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  MAX_BIASING_STRINGS,
  buildDietBiasingStrings,
  buildWorkoutBiasingStrings,
  cleanDietSpeechText,
  cleanWorkoutSpeechText,
  levenshteinDistance,
  parseDietTranscript,
  parseVoiceWorkoutTranscript,
  pickBestSpeechAlternative,
  resolveCanonicalExercise,
} from "./index";

describe("Zero-ML Post-STT Cleanup & Biasing Pipeline", () => {
  test("Stage 1 & 2 cleans workout fillers, spoken numbers, units, and homophones", () => {
    const cleaned = cleanWorkoutSpeechText(
      "uh did three sex of lot pulldown at twenty five kilos for ten raps",
    );
    assert.equal(cleaned, "did 3 sets of lat pulldown at 25 kg for 10 reps");

    const parsed = parseVoiceWorkoutTranscript({
      transcript: "uh three sex of lot pulldown at twenty five kilos for ten raps",
      preferred_unit: "kg",
      workout_date: "2026-12-11",
    });
    assert.equal(parsed.exercises[0]?.normalized_name, "Lat Pulldown (Cable)");
    assert.equal(parsed.exercises[0]?.sets.length, 3);
    assert.equal(parsed.exercises[0]?.sets[0]?.weight, 25);
    assert.equal(parsed.exercises[0]?.sets[0]?.reps, 10);
  });

  test("Stage 2 Levenshtein fuzzy matching fixes minor STT typos", () => {
    assert.equal(levenshteinDistance("benc press", "bench press"), 1);
    const resolved = resolveCanonicalExercise("benc press");
    assert.equal(resolved.name, "Barbell Bench Press");
  });

  test("Stage 1-3 Diet cleanup & parser handles Indian meals and units", () => {
    const cleaned = cleanDietSpeechText(
      "um two rottis, one bowl doll, one hundred and fifty gms panir, half scoop way protein",
    );
    assert.match(cleaned, /2 rotis/i);
    assert.match(cleaned, /1 bowl dal/i);
    assert.match(cleaned, /150 g paneer/i);
    assert.match(cleaned, /0\.5 scoop whey protein/i);

    const parsed = parseDietTranscript("2 rotis, 1 bowl dal, 150 grams paneer");
    assert.equal(parsed.confidence, "high");
    assert.equal(parsed.items.length, 3);
    assert.deepEqual(parsed.items[0], { foodName: "Roti", quantity: 2, unit: "piece" });
    assert.deepEqual(parsed.items[1], { foodName: "Dal", quantity: 1, unit: "bowl" });
    assert.deepEqual(parsed.items[2], { foodName: "Paneer", quantity: 150, unit: "g" });
  });

  test("Dynamic biasing builders deduplicate and stay under 100 phrases", () => {
    const manyRecent = Array.from({ length: 40 }, (_, i) => `Custom Exercise ${i}`);
    const workoutHints = buildWorkoutBiasingStrings(["RDL", ...manyRecent]);
    assert.ok(workoutHints.length <= MAX_BIASING_STRINGS);
    assert.equal(workoutHints.filter((s) => s.toLowerCase() === "rdl").length, 1);

    const manyFoods = Array.from({ length: 50 }, (_, i) => `Custom Food ${i}`);
    const dietHints = buildDietBiasingStrings(["Paneer", ...manyFoods]);
    assert.ok(dietHints.length <= MAX_BIASING_STRINGS);
    assert.equal(dietHints.filter((s) => s.toLowerCase() === "paneer").length, 1);
  });

  test("pickBestSpeechAlternative prefers gym-domain hypotheses over soundalikes", () => {
    const picked = pickBestSpeechAlternative(
      [
        { transcript: "bhai sahab girls", confidence: 0.89 },
        { transcript: "bicep girls", confidence: 0.8 },
      ],
      buildWorkoutBiasingStrings(["Bicep Curl (Dumbbell)"]),
    );
    assert.equal(picked, "bicep girls");
    assert.equal(cleanWorkoutSpeechText(picked), "bicep curl");
    assert.equal(cleanWorkoutSpeechText("did dinosaurs of incline DBA"), "did 3 sets of incline DB");
    assert.equal(
      cleanWorkoutSpeechText("3 sides of bicycles of 12 labs"),
      "3 sets of bicep curls of 12 reps",
    );
  });

  test("slot-based unit repair fixes garbled units after numbers without corrupting prose", () => {
    assert.equal(cleanWorkoutSpeechText("3 sits of 12 labs and 10 raps"), "3 sets of 12 reps and 10 reps");
    assert.equal(cleanWorkoutSpeechText("12 apps then 8 wraps"), "12 reps then 8 reps");
    assert.equal(cleanWorkoutSpeechText("pain on left side in the lab"), "pain on left side in the lab");
  });
});

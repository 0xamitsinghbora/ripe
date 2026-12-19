import assert from "node:assert/strict";
import { it } from "node:test";
import { parseVoiceWorkoutTranscript } from "./voiceWorkoutParser";

it("push-ups without a weight need no check; a machine lift does", () => {
  const read = (transcript: string) => parseVoiceWorkoutTranscript({ transcript, preferred_unit: "kg" });
  assert.deepEqual(read("push ups 2 sets of 12").ambiguities, []);
  assert.deepEqual(read("goblet squat 3 sets of 8").ambiguities, ["You didn't say a weight, so it's saved without one."]);
});

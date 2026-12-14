import assert from "node:assert/strict";
import { test } from "node:test";
import { mergeSpeechTranscript, speechLocaleFor, voiceErrorMessage } from "./voiceMeal";

void test("speechLocaleFor defaults India-first English and preserves English regional system tags", () => {
  assert.equal(speechLocaleFor(), "en-IN");
  assert.equal(speechLocaleFor("en-US"), "en-US");
  assert.equal(speechLocaleFor("hi-IN"), "en-IN");
  assert.equal(speechLocaleFor("es-ES"), "en-IN");
});

void test("mergeSpeechTranscript appends dictated words cleanly onto existing text", () => {
  assert.equal(mergeSpeechTranscript("", "2 roti 1 katori dal"), "2 roti 1 katori dal");
  assert.equal(mergeSpeechTranscript("   ", " 1 bowl poha "), "1 bowl poha");
  assert.equal(mergeSpeechTranscript("2 roti", "1 katori dal"), "2 roti 1 katori dal");
  assert.equal(mergeSpeechTranscript("2 roti, ", "1 katori dal"), "2 roti, 1 katori dal");
  assert.equal(mergeSpeechTranscript("2 roti", "   "), "2 roti");
});

void test("voiceErrorMessage maps known speech recognition error codes", () => {
  assert.match(voiceErrorMessage("not-allowed"), /microphone/i);
  assert.match(voiceErrorMessage("no-speech"), /catch any speech/i);
  assert.match(voiceErrorMessage("speech-timeout"), /catch any speech/i);
  assert.match(voiceErrorMessage("network"), /connection/i);
  assert.match(voiceErrorMessage("language-not-supported"), /not supported|isn't supported/i);
  assert.match(voiceErrorMessage("unavailable"), /available/i);
  assert.match(voiceErrorMessage("unknown"), /voice input/i);
});

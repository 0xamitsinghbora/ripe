import assert from "node:assert/strict";
import { test } from "node:test";
import { mergeSpeechTranscript, speechLocaleFor, voiceErrorKey } from "./voiceMeal";

void test("speechLocaleFor defaults India-first and preserves matching regional system tags", () => {
  assert.equal(speechLocaleFor("en"), "en-IN");
  assert.equal(speechLocaleFor("hi"), "hi-IN");
  assert.equal(speechLocaleFor("en", "en-US"), "en-US");
  assert.equal(speechLocaleFor("en", "hi-IN"), "en-IN");
  assert.equal(speechLocaleFor("hi", "en-IN"), "hi-IN");
  assert.equal(speechLocaleFor("es"), "es-ES");
});

void test("mergeSpeechTranscript appends dictated words cleanly onto existing text", () => {
  assert.equal(mergeSpeechTranscript("", "2 roti 1 katori dal"), "2 roti 1 katori dal");
  assert.equal(mergeSpeechTranscript("   ", " 1 bowl poha "), "1 bowl poha");
  assert.equal(mergeSpeechTranscript("2 roti", "1 katori dal"), "2 roti 1 katori dal");
  assert.equal(mergeSpeechTranscript("2 roti, ", "1 katori dal"), "2 roti, 1 katori dal");
  assert.equal(mergeSpeechTranscript("2 roti", "   "), "2 roti");
});

void test("voiceErrorKey maps known speech recognition error codes", () => {
  assert.equal(voiceErrorKey("not-allowed"), "manualMeal.voicePermission");
  assert.equal(voiceErrorKey("no-speech"), "manualMeal.voiceNoSpeech");
  assert.equal(voiceErrorKey("speech-timeout"), "manualMeal.voiceNoSpeech");
  assert.equal(voiceErrorKey("network"), "manualMeal.voiceOffline");
  assert.equal(voiceErrorKey("language-not-supported"), "manualMeal.voiceLanguage");
  assert.equal(voiceErrorKey("unavailable"), "manualMeal.voiceUnavailable");
  assert.equal(voiceErrorKey("unknown"), "manualMeal.voiceFailed");
});

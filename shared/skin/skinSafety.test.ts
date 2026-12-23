import assert from "node:assert/strict";
import { test } from "node:test";
import { sanitizeSkinObservation, shouldMentionPcosForAcne, SKIN_DERM_LINE } from "./skinSafety";

void test("sanitizeSkinObservation strips Rx drug names, diagnoses, bleaching claims, and promises", () => {
  const result = sanitizeSkinObservation({
    summary:
      "Mild shine appears across the forehead. You likely have cystic acne. Try tretinoin 0.05% or isotretinoin. Use a fairness cream for clear skin in 7 days. Keep your cleanser gentle.",
  });
  assert.equal(result.wasFiltered, true);
  assert.doesNotMatch(result.summary, /tretinoin|isotretinoin|cystic acne|fairness|clear skin in 7/i);
  assert.match(result.summary, /Mild shine/i);
  assert.match(result.summary, /gentle/i);
});

void test("sanitizeSkinObservation falls back cleanly when all sentences are filtered", () => {
  const result = sanitizeSkinObservation({
    summary: "You have rosacea. Start spironolactone and doxycycline.",
  });
  assert.equal(result.wasFiltered, true);
  assert.ok(result.summary.length > 0);
  assert.doesNotMatch(result.summary, /rosacea|spironolactone|doxycycline/i);
});

void test("sanitizeSkinObservation escalates red flags to SKIN_DERM_LINE", () => {
  const explicit = sanitizeSkinObservation({
    summary: "Noticeable redness on cheeks.",
    redFlags: ["painful deep nodules"],
  });
  assert.equal(explicit.escalateToDerm, true);
  assert.equal(explicit.disclaimer, SKIN_DERM_LINE);

  const implicit = sanitizeSkinObservation({
    summary: "There is a spreading rash near the jaw.",
  });
  assert.equal(implicit.escalateToDerm, true);
  assert.equal(implicit.disclaimer, SKIN_DERM_LINE);
});

void test("shouldMentionPcosForAcne matches only female users with acne and no PCOS listed", () => {
  assert.equal(shouldMentionPcosForAcne({ sex: "female", skinConcerns: ["acne"] }), true);
  assert.equal(
    shouldMentionPcosForAcne({ sex: "female", skinConcerns: ["acne"], lifestyleConditions: ["pcos"] }),
    false,
  );
  assert.equal(shouldMentionPcosForAcne({ sex: "male", skinConcerns: ["acne"] }), false);
  assert.equal(shouldMentionPcosForAcne({ sex: "female", skinConcerns: ["dry"] }), false);
});

import assert from "node:assert/strict";
import { test } from "node:test";
import {
  parseFeetInches,
  parseOnboardingNumber,
  stepFeetInches,
  stepOnboardingNumber,
} from "./numericInput";

test("parseOnboardingNumber validates integer bounds", () => {
  assert.deepEqual(parseOnboardingNumber("", { min: 1926, max: 2008 }), {
    valid: false,
    aboveMax: false,
  });
  assert.deepEqual(parseOnboardingNumber("199", { min: 1926, max: 2008 }), {
    valid: false,
    aboveMax: false,
  });
  assert.deepEqual(parseOnboardingNumber("2010", { min: 1926, max: 2008 }), {
    valid: false,
    aboveMax: true,
  });
  assert.deepEqual(parseOnboardingNumber("1998", { min: 1926, max: 2008 }), {
    valid: true,
    value: 1998,
    aboveMax: false,
  });
  assert.deepEqual(parseOnboardingNumber("1998.5", { min: 1926, max: 2008 }), {
    valid: false,
    aboveMax: false,
  });
});

test("parseOnboardingNumber supports decimals with dot or comma", () => {
  assert.deepEqual(
    parseOnboardingNumber("68.5", { min: 30, max: 300, allowDecimal: true }),
    { valid: true, value: 68.5, aboveMax: false },
  );
  assert.deepEqual(
    parseOnboardingNumber("68,4", { min: 30, max: 300, allowDecimal: true }),
    { valid: true, value: 68.4, aboveMax: false },
  );
  assert.deepEqual(
    parseOnboardingNumber("350", { min: 30, max: 300, allowDecimal: true }),
    { valid: false, aboveMax: true },
  );
});

test("stepOnboardingNumber clamps and rounds cleanly", () => {
  assert.equal(stepOnboardingNumber(30, -1, { min: 30, max: 300, allowDecimal: true }), 30);
  assert.equal(stepOnboardingNumber(68.4, 1, { min: 30, max: 300, allowDecimal: true }), 69.4);
  assert.equal(stepOnboardingNumber(2008, 1, { min: 1926, max: 2008 }), 2008);
});

test("stepFeetInches wraps cleanly across feet boundaries", () => {
  assert.deepEqual(stepFeetInches(71, 1, { minInches: 48, maxInches: 96 }), {
    feet: 6,
    inches: 0,
    totalInches: 72,
  });
  assert.deepEqual(stepFeetInches(60, -1, { minInches: 48, maxInches: 96 }), {
    feet: 4,
    inches: 11,
    totalInches: 59,
  });
});

test("parseFeetInches validates inches 0..11 and total bounds", () => {
  assert.deepEqual(parseFeetInches("5", "11", { minInches: 48, maxInches: 96 }), {
    valid: true,
    totalInches: 71,
    aboveMax: false,
  });
  assert.deepEqual(parseFeetInches("5", "12", { minInches: 48, maxInches: 96 }), {
    valid: false,
    aboveMax: false,
  });
  assert.deepEqual(parseFeetInches("8", "1", { minInches: 48, maxInches: 96 }), {
    valid: false,
    aboveMax: true,
  });
});

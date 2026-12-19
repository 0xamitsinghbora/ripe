import assert from "node:assert/strict";
import { test } from "node:test";
import { parseOnboardingNumber } from "./numericInput";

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

import assert from "node:assert/strict";
import { test } from "node:test";
import { productSpecsFor } from "./productSpecs";

void test("sensitive profile omits targeted serum spec and avoids fragrance", () => {
  const specs = productSpecsFor(["sensitive", "acne"]);
  assert.deepEqual(
    specs.map((s) => s.stepKind),
    ["cleanser", "moisturiser", "sunscreen"],
  );
  for (const spec of specs) {
    assert.ok(spec.lookFor.length >= 2);
    assert.ok(spec.avoid.length >= 2);
    assert.ok(spec.budgetHint.budget.includes("₹"));
  }
});

void test("maternity swaps acne serum suggestions away from salicylic/benzoyl/retinoids", () => {
  const specs = productSpecsFor(["acne"], { maternity: true, climate: "humid" });
  const serum = specs.find((s) => s.stepKind === "treatment");
  assert.ok(serum);
  assert.ok(serum.lookFor.some((x) => /azelaic/i.test(x)));
  assert.ok(serum.avoid.some((x) => /retinoid/i.test(x)));
  assert.match(serum.texture, /water-light/i);
});

void test("productSpecsFor never emits whitening/bleaching claims", () => {
  const all = productSpecsFor(["pigmentation", "dull", "acne", "oily", "dry"]);
  const text = JSON.stringify(all);
  assert.doesNotMatch(text, /fairness|bleach|skin whitening/i);
});

void test("productSpecsFor honors deep toneBand and fragranceFree preference", () => {
  const specs = productSpecsFor(["pigmentation"], { toneBand: "deep", fragranceFree: true });
  const cleanser = specs.find((s) => s.stepKind === "cleanser");
  const sunscreen = specs.find((s) => s.stepKind === "sunscreen");
  assert.ok(cleanser?.lookFor.some((x) => /fragrance-free/i.test(x)));
  assert.ok(sunscreen?.lookFor.some((x) => /invisible|sheer/i.test(x)));
  assert.doesNotMatch(JSON.stringify(specs), /fairness|bleach|skin whitening/i);
});

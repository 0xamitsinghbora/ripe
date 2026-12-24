import assert from "node:assert/strict";
import { test } from "node:test";
import { INCI_DICTIONARY } from "./inciDictionary";
import { analyzeIngredients, parseIngredientList } from "./ingredients";

void test("parseIngredientList handles labels, newlines, semicolons, and duplicates", () => {
  const parsed = parseIngredientList(
    "Ingredients: Aqua (Water), Glycerin;\nNiacinamide 5%, glycerin, Fragrance (Parfum).",
  );
  assert.equal(parsed.length, 4);
  assert.equal(parsed[0], "Aqua (Water)");
  assert.equal(parsed[2], "Niacinamide 5%");
});

void test("analyzeIngredients flags barrier support and stays low caution on gentle formula", () => {
  const res = analyzeIngredients({
    rawText: "Aqua, Glycerin, Ceramide NP, Panthenol, Allantoin, Squalane",
    concerns: ["sensitive", "dry"],
  });
  assert.equal(res.method, "rules");
  assert.equal(res.recognizedCount, 6);
  assert.equal(res.overallCaution, "low");
  assert.equal(res.warnings.length, 0);
  assert.ok(res.items.some((i) => i.flags.includes("barrier_support")));
  assert.ok(res.items.some((i) => i.flags.includes("soothing")));
});

void test("analyzeIngredients flags fragrance and essential oils as high caution for sensitive skin", () => {
  const res = analyzeIngredients({
    rawText: "Aqua, Glycerin, Lavender Oil, Parfum, Linalool",
    concerns: ["sensitive"],
  });
  assert.equal(res.overallCaution, "high");
  assert.ok(res.items.some((i) => i.flags.includes("fragrance")));
  assert.ok(res.items.some((i) => i.flags.includes("essential_oil")));
  assert.ok(res.warnings.some((w) => /sensitive/i.test(w)));
});

void test("analyzeIngredients distinguishes fatty alcohols from drying alcohols", () => {
  const safe = analyzeIngredients({
    rawText: "Aqua, Cetearyl Alcohol, Cetyl Alcohol",
    concerns: ["sensitive", "dry"],
  });
  assert.equal(safe.overallCaution, "low");
  assert.equal(safe.items.some((i) => i.flags.includes("drying_alcohol")), false);

  const drying = analyzeIngredients({
    rawText: "Aqua, Alcohol Denat.",
    concerns: ["sensitive"],
  });
  assert.equal(drying.overallCaution, "moderate");
  assert.equal(drying.items.some((i) => i.flags.includes("drying_alcohol")), true);
});

void test("analyzeIngredients raises high caution on maternity + retinoid/salicylic acid", () => {
  const retinoid = analyzeIngredients({
    rawText: "Aqua, Squalane, Retinol",
    maternity: true,
  });
  assert.equal(retinoid.overallCaution, "high");
  assert.ok(retinoid.items.some((i) => i.flags.includes("maternity_caution")));
  assert.ok(retinoid.warnings.some((w) => /pregnancy|breastfeeding/i.test(w)));

  const bha = analyzeIngredients({
    rawText: "Aqua, 2% Salicylic Acid",
    maternity: true,
  });
  assert.equal(bha.overallCaution, "high");
  assert.ok(bha.items.some((i) => i.flags.includes("maternity_caution")));
});

void test("analyzeIngredients detects active overlap and stacking conflicts with current routine", () => {
  const overlap = analyzeIngredients({
    rawText: "Aqua, Salicylic Acid",
    routineActiveKeys: ["salicylic_acid"],
  });
  assert.equal(overlap.overallCaution, "high");
  assert.ok(overlap.items.some((i) => i.flags.includes("active_conflict")));

  const stacking = analyzeIngredients({
    rawText: "Aqua, Glycolic Acid",
    routineActiveKeys: ["salicylic_acid"],
  });
  assert.equal(stacking.overallCaution, "moderate");
  assert.ok(stacking.items.some((i) => i.flags.includes("active_conflict")));
});

void test("analyzeIngredients flags comedogenic oils for acne-prone skin", () => {
  const res = analyzeIngredients({
    rawText: "Aqua, Cocos Nucifera Oil, Isopropyl Myristate",
    concerns: ["acne"],
  });
  assert.equal(res.overallCaution, "moderate");
  assert.ok(res.items.some((i) => i.flags.includes("comedogenic_risk")));
});

void test("INCI dictionary has at least 300 unique entries and honors fragranceFree preference", () => {
  assert.ok(INCI_DICTIONARY.length >= 300, `Expected >= 300 entries, got ${INCI_DICTIONARY.length}`);
  const keys = INCI_DICTIONARY.map((e) => e.key);
  assert.equal(new Set(keys).size, keys.length, "INCI dictionary keys must be unique");

  const res = analyzeIngredients({
    rawText: "Aqua, Glycerin, Fragrance (Parfum)",
    fragranceFree: true,
  });
  assert.equal(res.overallCaution, "high");
  assert.ok(res.warnings.some((w) => /fragrance-free/i.test(w)));
});

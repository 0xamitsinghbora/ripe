import assert from "node:assert/strict";
import { test } from "node:test";
import type { BarcodeProduct } from "../../shared/barcode";
import { productFactsFromBarcode, type ProductFacts } from "../../shared/nutrition/productVerdict";
import { productVerdict } from "../src/nutrition/productVerdict";

/** A cream biscuit: sugary, saturated fat, refined flour. */
const biscuit: ProductFacts = {
  name: "Cream biscuit",
  per100g: { kcal: 490, protein: 5.5, carbs: 70, fat: 21, sugar: 34, saturatedFat: 10, transFat: 0.1, sodiumMg: 300, fiber: 1.2 },
  ingredientsText: "Refined wheat flour (maida), sugar, palm oil, invert syrup, milk solids, salt",
};

/** Roasted chana: protein and fibre, little else. */
const chana: ProductFacts = {
  name: "Roasted chana",
  per100g: { kcal: 370, protein: 22, carbs: 58, fat: 5, sugar: 2, saturatedFat: 0.6, sodiumMg: 25, fiber: 17 },
  ingredientsText: "Bengal gram",
};

void test("a sugary, fatty biscuit is one to limit, and says why", () => {
  const verdict = productVerdict(biscuit, {});
  assert.equal(verdict.level, "limit");
  assert.ok(verdict.concerns.includes("sugar"));
  assert.ok(verdict.concerns.includes("saturatedFat"));
  assert.match(verdict.reasons[0].text, /High in sugar: 34 g per 100 g/);
});

void test("roasted chana is a good pick with protein and fibre", () => {
  const verdict = productVerdict(chana, { goal: "lose" });
  assert.equal(verdict.level, "good");
  assert.ok(verdict.reasons.some((r) => r.kind === "plus" && r.text.includes('protein')));
  assert.ok(verdict.reasons.some((r) => r.kind === "plus" && r.text.includes('fibre')));
});

void test("the same calories count against it when losing and for it when gaining", () => {
  const nuts: ProductFacts = { name: "Mixed nuts", per100g: { kcal: 600, protein: 20, carbs: 20, fat: 50, saturatedFat: 4.5, sugar: 4, fiber: 8 } };
  const losing = productVerdict(nuts, { goal: "lose" });
  assert.ok(losing.concerns.includes("calories"));
  const gaining = productVerdict(nuts, { goal: "gain" });
  assert.ok(!gaining.concerns.includes("calories"));
  assert.ok(gaining.reasons.some((r) => r.kind === "plus" && r.text.includes('gain')));
});

void test("medium sugar is flagged only for someone managing blood sugar", () => {
  const cereal: ProductFacts = { name: "Cereal", per100g: { kcal: 370, protein: 8, carbs: 78, fat: 2, sugar: 12, fiber: 2 } };
  assert.ok(!productVerdict(cereal, {}).concerns.includes("sugar"));
  const sensitive = productVerdict(cereal, { conditions: ["prediabetes"] });
  assert.ok(sensitive.concerns.includes("sugar"));
  assert.ok(sensitive.concerns.includes("refinedCarbs"));
});

void test("a drink is held to the per-100 ml thresholds", () => {
  const cola: ProductFacts = { name: "Cola", liquid: true, per100g: { kcal: 44, protein: 0, carbs: 11, fat: 0, sugar: 11 } };
  const verdict = productVerdict(cola, {});
  assert.ok(verdict.concerns.includes("sugar"));
  assert.match(verdict.reasons[0].text, /per 100 ml/);
});

void test("a diet or allergy clash makes it one to avoid, whatever the nutrition", () => {
  const verdict = productVerdict(biscuit, { diet: "vegan" });
  assert.equal(verdict.level, "avoid");
  assert.match(verdict.reasons[0].text, /Not vegan: contains milk solids/);
  const allergic = productVerdict(chana, { allergies: ["gluten"] });
  assert.equal(allergic.level, "good", "chana has no gluten");
  assert.equal(productVerdict(biscuit, { allergies: ["gluten"] }).level, "avoid");
});

void test("with no ingredient list, a restricted diet gets a note to check the pack", () => {
  const { ingredientsText: _, ...noList } = chana;
  const verdict = productVerdict(noList, { diet: "jain" });
  assert.ok(verdict.reasons.some((r) => r.kind === "note" && r.text.includes('check the pack')));
  assert.equal(productVerdict(noList, {}).reasons.filter((r) => r.kind === "note").length, 0);
});

void test("vanaspati in the ingredients counts as trans fat", () => {
  const verdict = productVerdict(
    { name: "Namkeen", per100g: { kcal: 520, protein: 12, carbs: 45, fat: 32 }, ingredientsText: "Gram flour, vanaspati, salt" },
    {}
  );
  assert.ok(verdict.concerns.includes("transFat"));
  assert.equal(verdict.level, "limit");
});

void test("barcode facts turn sodium from grams into mg and spot a drink", () => {
  const product = {
    barcode: "8901234567890",
    name: "Juice",
    fullName: "Brand Juice",
    servingSize: "200 ml",
    servingGrams: 200,
    macrosPer100g: { protein: 0, carbs: 12, fat: 0 },
    macrosPerServing: { protein: 0, carbs: 24, fat: 0 },
    nutrients: { sodiumNa: 0.015, sugarsTotal: 11.5 },
    caloriesPer100g: 48,
    caloriesPerServing: 96,
    ingredientsText: "Water, sugar, mango pulp",
    cachedAt: 0,
  } satisfies BarcodeProduct;
  const facts = productFactsFromBarcode(product);
  assert.equal(facts.liquid, true);
  assert.equal(facts.per100g.sodiumMg, 15);
  assert.equal(facts.per100g.sugar, 11.5);
  assert.equal(facts.ingredientsText, "Water, sugar, mango pulp");
});

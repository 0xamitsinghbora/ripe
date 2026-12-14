import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  cosineSimilarity,
  createSemanticFoodIndex,
  embedFoodText,
  SEMANTIC_COSINE_THRESHOLD,
} from "../src/food/fdc/semanticVector";
import { computeMealGutHealth } from "../src/services/foods";

describe("Tier-2 hybrid semantic vector search", () => {
  test("matches misspelled or colloquial food names above >= 0.88 cosine threshold", () => {
    const index = createSemanticFoodIndex([
      { id: "indb:ASC215", name: "Spinach paneer (Palak paneer)", source: "india" },
      { id: "indb:ASC151", name: "Moong dal tadka", source: "india" },
      { id: "fdc:171477", name: "Chicken breast grilled", source: "fdc" },
      { id: "indb:ASC096", name: "Chapati/Roti", source: "india" },
    ]);

    const hits = index.search("moong dhal tadkka", SEMANTIC_COSINE_THRESHOLD, 3);
    assert.ok(hits.length > 0, "Expected semantic hit for misspelled 'moong dhal tadkka'");
    assert.equal(hits[0].id, "indb:ASC151");
    assert.ok(hits[0].cosine >= SEMANTIC_COSINE_THRESHOLD);

    const exact = cosineSimilarity(embedFoodText("palak paneer"), embedFoodText("palak paneer"));
    assert.ok(exact > 0.99);

    const unrelated = cosineSimilarity(embedFoodText("palak paneer"), embedFoodText("chocolate brownie"));
    assert.ok(unrelated < SEMANTIC_COSINE_THRESHOLD);
  });

  test("computes deterministic gutHealth scores", () => {
    const gut = computeMealGutHealth([
      {
        name: "Plain Curd (Dahi)",
        grams: 150,
        macrosPer100g: { calories: 60, protein: 3.1, carbs: 4.7, fat: 3.0 },
        microsPer100g: { score: 0, fiber: 0, sugar: 0, sodium: 0 },
      } as never,
      {
        name: "Moong Dal Tadka",
        grams: 200,
        macrosPer100g: { calories: 110, protein: 6.5, carbs: 16, fat: 2.0 },
        microsPer100g: { score: 0, fiber: 4, sugar: 0, sodium: 0 },
      } as never,
    ]);
    assert.equal(gut.probioticCfuTier, 2);
    assert.ok(gut.prebioticScore >= 1.5);
  });
});

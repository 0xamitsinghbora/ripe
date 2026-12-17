import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { createLookupCache } from "../src/services/cache";
import { suggestProductSwaps } from "../src/services/productSwaps";
import type { Ai } from "../src/ai/model";

const biscuit = {
  name: "Cream biscuit",
  per100g: { kcal: 490, protein: 5.5, carbs: 70, fat: 21, sugar: 34, saturatedFat: 10, sodiumMg: 300 },
  ingredientsText: "Maida, sugar, palm oil, milk solids",
};

function memoryCache() {
  const store = new Map<string, unknown>();
  return {
    get<T>(key: string): Promise<T | null> {
      return Promise.resolve((store.get(key) as T | undefined) ?? null);
    },
    set(key: string, value: unknown): Promise<void> {
      store.set(key, value);
      return Promise.resolve();
    },
  } satisfies ReturnType<typeof createLookupCache>;
}

describe("suggestProductSwaps", () => {
  test("caches swaps per product and profile and caps maxOutputTokens", async () => {
    const calls: { maxOutputTokens?: number }[] = [];
    const ai: Ai = {
      json(_prompt, options) {
        calls.push({ maxOutputTokens: options?.maxOutputTokens });
        return Promise.resolve({
          swaps: [{ name: "Roasted chana", why: "Protein and fibre, little sugar." }],
        });
      },
    };
    const cache = memoryCache();
    const request = { product: biscuit, profile: { goal: "lose" as const, diet: "vegan" as const, allergies: ["nuts"] } };

    const first = await suggestProductSwaps(ai, request, () => undefined, cache);
    assert.equal(first.generatedByModel, true);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].maxOutputTokens, 1024);

    const second = await suggestProductSwaps(ai, request, () => undefined, cache);
    assert.equal(second.generatedByModel, true);
    assert.deepEqual(second.swaps, first.swaps);
    assert.equal(calls.length, 1, "cached response should avoid a second Gemini call");
  });
});

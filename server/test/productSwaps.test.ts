import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { createLookupCache } from "../src/services/cache";
import { fallbackSwaps } from "../src/nutrition/productSwaps";
import { productVerdict } from "../src/nutrition/productVerdict";
import { suggestProductSwaps } from "../src/services/productSwaps";
import type { Ai } from "../src/ai/model";
import type { ProductFacts } from "../../shared/nutrition/productVerdict";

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

  test("fallback swaps respect drink/snack kind, vegan diet, allergies, and good picks", () => {
    const cola: ProductFacts = { name: "Cola", liquid: true, per100g: { kcal: 44, protein: 0, carbs: 11, fat: 0, sugar: 11 } };
    const chips: ProductFacts = { name: "Chips", per100g: { kcal: 540, protein: 6, carbs: 52, fat: 34, saturatedFat: 14, sodiumMg: 700 } };
    const chana: ProductFacts = { name: "Chana", per100g: { kcal: 370, protein: 22, carbs: 58, fat: 5, sugar: 2, fiber: 17 } };

    const drinks = fallbackSwaps(cola, productVerdict(cola, {}), {});
    assert.ok(drinks.length > 0);
    assert.ok(drinks.some((s) => /nimbu/i.test(s.name)));
    const snacks = fallbackSwaps(chips, productVerdict(chips, {}), {});
    assert.equal(snacks.length, 3);
    assert.ok(snacks.every((s) => !/pani|chaas|soda|coconut water/i.test(s.name)));

    const vegan = fallbackSwaps(cola, productVerdict(cola, {}), { diet: "vegan" });
    assert.ok(vegan.every((s) => !/chaas/i.test(s.name)));
    const nutFree = fallbackSwaps(chips, productVerdict(chips, {}), { allergies: ["nuts", "soy"] });
    assert.ok(nutFree.every((s) => !/nuts/i.test(s.name)));

    assert.deepEqual(fallbackSwaps(chana, productVerdict(chana, {}), {}), []);
  });
});

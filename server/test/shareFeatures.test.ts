import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Ai } from "../src/ai/model";
import { injectSavedRecipesIntoPlan } from "../src/plans/engine/savedRecipeInject";
import type { LookupCache } from "../src/services/cache";
import { extractJsonLdRecipe } from "../src/services/jsonLdRecipe";
import { createRecipeService } from "../src/services/recipes";
import { createWorkoutImportService } from "../src/services/workoutImport";
import type { DietPlan } from "../../shared/plans";

function memoryCache(): LookupCache & { store: Map<string, unknown> } {
  const store = new Map<string, unknown>();
  return {
    store,
    get<T>(key: string) {
      return Promise.resolve((store.get(key) as T | undefined) ?? null);
    },
    set(key: string, value: unknown) {
      store.set(key, value);
      return Promise.resolve();
    },
  };
}

function countingAi(reply: unknown): { ai: Ai; calls: () => number } {
  let count = 0;
  return {
    ai: {
      json() {
        count++;
        return Promise.resolve(reply);
      },
    },
    calls: () => count,
  };
}

describe("extractJsonLdRecipe", () => {
  it("extracts schema.org Recipe from HTML @graph", () => {
    const html = `<html><head><script type="application/ld+json">${JSON.stringify({
      "@graph": [
        { "@type": "WebPage", name: "Blog" },
        {
          "@type": "Recipe",
          name: "High Protein Paneer Bhurji",
          recipeIngredient: ["150g paneer", "100g tomato", "1 tbsp oil"],
          recipeInstructions: [{ "@type": "HowToStep", text: "Crumble paneer and cook." }],
          prepTime: "PT5M",
          cookTime: "PT10M",
        },
      ],
    })}</script></head></html>`;
    const parsed = extractJsonLdRecipe(html);
    assert.ok(parsed);
    assert.equal(parsed.name, "High Protein Paneer Bhurji");
    assert.equal(parsed.ingredients.length, 3);
    assert.equal(parsed.prepMinutes, 5);
    assert.equal(parsed.cookMinutes, 10);
  });
});

describe("recipe import ladder", () => {
  it("imports JSON-LD pages without calling Gemini", async () => {
    const cache = memoryCache();
    const { ai, calls } = countingAi({});
    const recipes = createRecipeService({
      ai,
      cache,
      fetchPage: () =>
        Promise.resolve(
          `<html><head><script type="application/ld+json">{"@type":"Recipe","name":"Moong Dal Chilla","recipeIngredient":["100g moong dal","50g paneer"]}</script></head></html>`,
        ),
    });
    const res = await recipes.importRecipeFromUrl({ url: "https://example.com/chilla" });
    assert.equal(res.status, "ok");
    assert.equal(res.sourceBasis, "json_ld");
    assert.equal(res.generatedByModel, false);
    assert.equal(calls(), 0);
  });

  it("returns needs_input when Instagram hides captions", async () => {
    const cache = memoryCache();
    const { ai, calls } = countingAi({});
    const recipes = createRecipeService({
      ai,
      cache,
      fetchPage: () => Promise.resolve(`<html><head><meta property="og:description" content="Log in to Instagram"></head></html>`),
    });
    const res = await recipes.importRecipeFromUrl({ url: "https://www.instagram.com/reel/AbCd1234/" });
    assert.equal(res.status, "needs_input");
    assert.equal(calls(), 0);
  });
});

describe("injectSavedRecipesIntoPlan", () => {
  it("injects matching recipe and blocks allergen/jain conflicts", () => {
    const basePlan: DietPlan = {
      days: [
        {
          totalCalories: 1500,
          totalMacros: { protein: 90, carbs: 160, fat: 50 },
          meals: [
            {
              name: "Default Lunch",
              mealType: "lunch",
              foods: [{ name: "Dal", grams: 200, calories: 500, macros: { protein: 25, carbs: 60, fat: 15 } }],
              totalCalories: 500,
              totalMacros: { protein: 25, carbs: 60, fat: 15 },
            },
          ],
        },
      ],
    };
    const next = injectSavedRecipesIntoPlan(basePlan, {
      locale: { currencySymbol: "₹", isIndianRegion: true },
      dietaryPreference: "jain",
      allergies: ["peanut"],
      monthlyBudget: "moderate",
      savedRecipes: [
        {
          id: "bad-peanut",
          name: "Peanut Noodles",
          mealTypes: ["lunch"],
          calories: 500,
          protein: 20,
          carbs: 60,
          fat: 18,
          allergens: ["peanut"],
          foods: [{ name: "Peanut sauce", grams: 50, calories: 500, protein: 20, carbs: 60, fat: 18 }],
        },
        {
          id: "good-jain",
          name: "Jain Paneer Bowl",
          mealTypes: ["lunch"],
          calories: 520,
          protein: 32,
          carbs: 48,
          fat: 20,
          dietTags: ["jain"],
          foods: [{ name: "Paneer", grams: 150, calories: 520, protein: 32, carbs: 48, fat: 20 }],
        },
      ],
    });
    assert.equal(next.days[0]?.meals[0]?.name, "Jain Paneer Bowl");
  });
});

describe("workoutImport service", () => {
  it("parses structured lines without Gemini and isolates user injuries from cache", async () => {
    const cache = memoryCache();
    const { ai, calls } = countingAi({});
    const svc = createWorkoutImportService({
      ai,
      cache,
      fetchHtml: () => Promise.resolve(`<html><title>Upper Body</title><body>Push-Up 3x12\nInverted Row 3x10</body></html>`),
    });
    const res1 = await svc.importAndDebunk({
      url: "https://example.com/upper",
      profileContext: { level: "beginner", injuries: ["shoulder"] },
    });
    assert.equal(res1.status, "ok");
    assert.equal(calls(), 0);
    // Ensure cached entry has NO personal injuries or audit verdict
    const cachedVal = JSON.stringify([...cache.store.values()]);
    assert.doesNotMatch(cachedVal, /shoulder/i);
    assert.doesNotMatch(cachedVal, /audit/i);
  });

  it("returns needs_input on blocked Instagram workout URL", async () => {
    const cache = memoryCache();
    const { ai, calls } = countingAi({});
    const svc = createWorkoutImportService({
      ai,
      cache,
      fetchHtml: () => Promise.resolve(`<html><meta property="og:description" content="Create an account on Instagram"></html>`),
    });
    const res = await svc.importAndDebunk({ url: "https://www.instagram.com/reel/WkOut123/" });
    assert.equal(res.status, "needs_input");
    assert.equal(calls(), 0);
  });
});

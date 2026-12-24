import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { createRecipeService, modelPer100g, normalizeBatchPrepReply, usualDish } from "../src/services/recipes";
import { cravingRecipePrompt, importRecipeTextPrompt, mealRecipeUserPrompt } from "../src/ai/prompts";
import { foodMinutes, mealMinutes } from "../../shared/plans/cookTime";
import { ApiError } from "../src/http";
import { UnsafeUrlError } from "../src/net/publicFetch";
import { generateVerifiedSeasonalDrops } from "../scripts/recipes/seasonalDrops";
import type { LookupCache } from "../src/services/cache";
import { recipeAllergies, recipeDiet, recipeFoods, recipeKitchen } from "../src/plans/recipes/recipeKey";
import { rotateFlavorFirstVariant } from "../src/plans/engine/mealArchetypes";
import {
  allergyConflicts,
  formatAmount,
  inferScalingType,
  linkRecipeFoodIds,
  normalizeRecipeReply,
  parseQuantity,
  scaleIngredientQuantity,
  serveRecipe,
  type StoredRecipe,
} from "../src/plans/recipes/scaleRecipe";

const memoryCache = (): LookupCache => {
  const store = new Map<string, unknown>();
  return {
    get: <T>(key: string) => Promise.resolve((store.get(key) as T | undefined) ?? null),
    set: (key: string, value: unknown) => {
      store.set(key, value);
      return Promise.resolve();
    },
  };
};

const recipe = (ingredients: Partial<StoredRecipe["ingredients"][number]>[]): StoredRecipe => ({
  prepMinutes: 5,
  cookMinutes: 10,
  ingredients: ingredients.map((i) => ({ name: "x", quantity: null, unit: "", kind: "count", food: null, allergens: [], ...i })),
  steps: ["Cook."],
  tips: [],
});

describe("recipe keys", () => {
  test("kitchens that cook a dish the same way share a key", () => {
    assert.deepEqual(recipeKitchen(), ["stove", "pressure_cooker", "mixer_grinder"]);
    assert.deepEqual(recipeKitchen(["induction", "pressure_cooker", "mixer_grinder", "fridge", "kettle", "microwave"]), recipeKitchen());
    assert.deepEqual(recipeKitchen(["gas_stove", "air_fryer"]), ["stove", "air_fryer"]);
    // With nothing to cook on, every appliance that heats matters.
    assert.deepEqual(recipeKitchen(["microwave", "kettle", "fridge"]), ["microwave", "kettle"]);
  });

  test("diets that add nothing to a dish share a key", () => {
    for (const diet of ["none", "vegetarian", "eggetarian", undefined]) assert.equal(recipeDiet(diet), "std");
    assert.equal(recipeDiet("jain"), "jain");
    assert.equal(recipeDiet("vegan"), "vegan");
  });

  test("allergies become allergens, other words stay as written", () => {
    assert.deepEqual(recipeAllergies(["Lactose", "nuts", "none", " Mushroom "]), ["dairy", "mushroom", "peanut", "tree_nut"]);
  });

  test("foods are named one way, merged and sorted", () => {
    assert.deepEqual(recipeFoods([{ name: " Roti ", grams: 40 }, { name: "Moong  Dal", grams: 199.6 }, { name: "roti", grams: 40 }]), [
      { name: "moong dal", grams: 200 },
      { name: "roti", grams: 80 },
    ]);
  });
});

describe("recipe scaling", () => {
  test("amounts round the way a cook measures", () => {
    assert.equal(formatAmount(63, "g", "metric"), "65 g");
    assert.equal(formatAmount(143, "g", "metric"), "140 g");
    assert.equal(formatAmount(3.4, "g", "metric"), "3 g");
    assert.equal(formatAmount(0.1, "tsp", "spoon"), "¼ tsp");
    assert.equal(formatAmount(1.4, "tsp", "spoon"), "1½ tsp");
    assert.equal(formatAmount(0.7, "piece", "count"), "½ piece");
    assert.equal(formatAmount(2.6, "clove", "count"), "3 clove");
    assert.equal(formatAmount(null, "to taste", "count"), "to taste");
  });

  test("quantities are read from numbers, fractions and amounts", () => {
    assert.equal(parseQuantity("1 1/2"), 1.5);
    assert.equal(parseQuantity("½"), 0.5);
    assert.equal(parseQuantity("1½"), 1.5);
    assert.equal(parseQuantity("a pinch"), null);
    const stored = normalizeRecipeReply(
      {
        steps: ["Boil."],
        ingredients: [
          { name: "water", quantity: 0.25, unit: "l", food: 1 },
          { name: "jeera", amount: "1/2 tsp", food: 9 },
          { name: "salt", quantity: null, unit: "to taste", allergens: ["salt", "gluten"] },
        ],
      },
      1
    )!;
    assert.deepEqual(
      stored.ingredients.map(({ quantity, unit, kind, food, allergens }) => ({ quantity, unit, kind, food, allergens })),
      [
        { quantity: 250, unit: "ml", kind: "metric", food: 0, allergens: [] },
        { quantity: 0.5, unit: "tsp", kind: "spoon", food: null, allergens: [] },
        { quantity: null, unit: "to taste", kind: "count", food: null, allergens: ["gluten"] },
      ]
    );
  });

  test("each ingredient scales with its food, shared ones with the meal, within limits", () => {
    const cached = {
      foods: [
        { name: "dal", grams: 200 },
        { name: "rice", grams: 100 },
      ],
      recipe: recipe([
        { name: "toor dal", quantity: 60, unit: "g", kind: "metric", food: 0 },
        { name: "rice", quantity: 35, unit: "g", kind: "metric", food: 1 },
        { name: "oil", quantity: 1, unit: "tsp", kind: "spoon", food: null },
      ]),
    };
    const served = serveRecipe(cached, [
      { name: "dal", grams: 100 },
      { name: "rice", grams: 2000 },
    ]);
    // Dal halves (linear); rice is capped at 4x; oil scales sublinearly 1 + 0.5*(4 - 1) = 2.5 tsp.
    assert.deepEqual(served.ingredients.map((i) => i.amount), ["30 g", "140 g", "2½ tsp"]);
  });
});

describe("recipe allergies", () => {
  test("a recipe conflicts through the model's tags or an ingredient's name", () => {
    const r = recipe([
      { name: "brinjal (eggplant)" },
      { name: "hing" },
      { name: "oil", allergens: ["mustard"] },
      { name: "button mushrooms" },
    ]);
    assert.deepEqual(allergyConflicts(r, ["dairy", "egg", "gluten", "mushroom", "mustard"]), ["gluten", "mushroom", "mustard"]);
  });
});

describe("sunday batch prep normalization", () => {
  test("clamps and validates structured parallel batch-prep timeline responses", () => {
    assert.equal(normalizeBatchPrepReply({ totalMinutes: 60, steps: [] }), null);
    const timeline = normalizeBatchPrepReply({
      totalMinutes: 75,
      summary: "Parallel Sunday batch prep for dal and paneer base.",
      steps: [
        {
          windowLabel: "0–15 min",
          startMinute: 0,
          endMinute: 15,
          station: "Pressure cooker",
          title: "Wash & soak dal",
          detail: "Pressure-cook toor dal while chopping aromatics.",
        },
        {
          windowLabel: "",
          startMinute: 15,
          endMinute: 45,
          title: "Simmer onion-tomato masala",
          detail: "Roast spices and divide into airtight dabbas.",
        },
      ],
      storageTips: ["Cool fully before sealing."],
    });
    assert.ok(timeline);
    assert.equal(timeline.totalMinutes, 75);
    assert.equal(timeline.generatedByModel, true);
    assert.equal(timeline.steps[1].windowLabel, "15–45 min");
    assert.deepEqual(timeline.storageTips, ["Cool fully before sealing."]);
  });
});

describe("recipe schema foodId, sublinear/discrete scaling & Flavor-First rotation", () => {
  test("linear, discrete (0.5 snap) and sublinear scaling behave predictably across 0.5x to 2.0x", () => {
    assert.equal(scaleIngredientQuantity(100, 0.5, "linear"), 50);
    assert.equal(scaleIngredientQuantity(100, 2.0, "linear"), 200);
    // Oil/spice sublinear curve: 1 + 0.5*(m - 1)
    assert.equal(scaleIngredientQuantity(2, 0.5, "sublinear"), 1.5);
    assert.equal(scaleIngredientQuantity(2, 1.0, "sublinear"), 2);
    assert.equal(scaleIngredientQuantity(2, 1.5, "sublinear"), 2.5);
    assert.equal(scaleIngredientQuantity(2, 2.0, "sublinear"), 3);
    // Discrete eggs/pieces snap to 0.5
    assert.equal(scaleIngredientQuantity(1, 0.7, "discrete"), 0.5);
    assert.equal(scaleIngredientQuantity(1, 1.3, "discrete"), 1.5);
    assert.equal(inferScalingType("mustard oil", "metric", "g"), "sublinear");
  });

  test("normalizeRecipeReply, linkRecipeFoodIds, batchPrepNotes & rotateFlavorFirstVariant round-trip", () => {
    const parsed = normalizeRecipeReply(
      {
        prepMinutes: 10,
        cookMinutes: 15,
        ingredients: [
          { name: "toor dal", quantity: 60, unit: "g", food: 1, allergens: [], role: "protein", householdUnit: "1/3 cup" },
          { name: "ghee", quantity: 1, unit: "tsp", food: 0, allergens: ["dairy"] },
        ],
        steps: ["Boil dal.", "Temper ghee."],
        tips: ["Serve hot."],
        batchPrepNotes: {
          storeSeparately: ["coriander garnish"],
          fridgeLifeDays: 4,
          reheatMethod: "Simmer covered 3 min.",
        },
      },
      1,
    )!;
    const linked = linkRecipeFoodIds(parsed, (n) => (n === "toor dal" ? "ifct_B001" : "ifct_F001"));
    assert.equal(linked.ingredients[0].foodId, "ifct_B001");
    assert.equal(linked.ingredients[0].scalingType, "linear");
    assert.equal(linked.ingredients[1].scalingType, "sublinear");
    const served = serveRecipe({ foods: [{ name: "dal", grams: 200 }], recipe: linked }, [{ name: "dal", grams: 400 }]);
    assert.equal(served.ingredients[0].amount, "120 g");
    assert.equal(served.ingredients[0].foodId, "ifct_B001");
    assert.equal(served.ingredients[1].amount, "1½ tsp");
    assert.equal(served.batchPrepNotes?.fridgeLifeDays, 4);

    const a = rotateFlavorFirstVariant("indian-lunch-plate", "indian", 0);
    const b = rotateFlavorFirstVariant("indian-lunch-plate", "indian", 1);
    assert.notEqual(a.flavorMaker, b.flavorMaker);
  });
});

describe("craving generator, URL importer & community_verified ratings", () => {
  const tofuReply = {
    name: "Crispy Chilli Tofu",
    prepMinutes: 10,
    cookMinutes: 12,
    ingredients: [
      { name: "tofu", quantity: 150, unit: "g", gramsEstimate: 150, scalingType: "linear", allergens: ["soy"], kcal: 216, protein: 23.7, carbs: 4.2, fat: 13 },
      { name: "cooking oil", quantity: 1, unit: "tsp", gramsEstimate: 5, scalingType: "sublinear", allergens: [], kcal: 44, protein: 0, carbs: 0, fat: 5 },
    ],
    steps: ["Press and cube the tofu.", "Sear it in hot oil until crisp."],
    tips: [],
  };

  test("a craving is the dish the model wrote, scaled to a target only when one is given", async () => {
    const prompts: string[] = [];
    const service = createRecipeService({
      ai: {
        json: (prompt) => {
          prompts.push(prompt);
          return Promise.resolve(tofuReply);
        },
      },
      cache: memoryCache(),
      resolveFood: (q) => ({
        foodId: `ifct_${q.replace(/\s+/g, "_")}`,
        name: q,
        macrosPer100g: { calories: 144, protein: 15.8, carbs: 2.8, fat: 8.7 },
      }),
    });
    const scaled = await service.cravingRecipe({ prompt: "crispy spicy tofu under ₹100", targetCalories: 450, maxBudgetInr: 100, dietaryPreference: "vegan" });
    assert.equal(scaled.recipe.name, "Crispy Chilli Tofu");
    assert.equal(scaled.recipe.source, "craving_generated");
    assert.ok(scaled.recipe.ingredients.every((i) => i.foodId?.startsWith("ifct_")));
    const cal = scaled.recipe.nutrition?.calories ?? 0;
    assert.ok(Math.abs(cal - 450) <= 23, `Expected ~450 kcal ±5%, got ${cal}`);
    assert.ok((scaled.recipe.estimatedCostInr ?? 0) > 0);

    // No target: the serving the model wrote, and the slot it is for reaches the prompt.
    const own = await service.cravingRecipe({ prompt: "chilli tofu", mealType: "breakfast", dietaryPreference: "vegan" });
    assert.equal(own.recipe.nutrition?.calories, Math.round((150 * 144 + 5 * 144) / 100));
    assert.match(prompts.at(-1) ?? "", /Meal: breakfast/);
    assert.match(prompts.at(-1) ?? "", /normal home serving/);

    const tightBudget = await service.cravingRecipe({ prompt: "chilli tofu", targetCalories: 500, maxBudgetInr: 15, dietaryPreference: "vegan" });
    assert.ok(tightBudget.recipe.tips.some((t) => /budget/i.test(t)), "Expected budget warning tip when maxBudgetInr is exceeded");
  });

  test("an ingredient no food table knows takes the model's nutrition", async () => {
    const service = createRecipeService({ ai: { json: () => Promise.resolve(tofuReply) }, cache: memoryCache(), resolveFood: () => null });
    const { recipe } = await service.cravingRecipe({ prompt: "chilli tofu", dietaryPreference: "vegan" });
    assert.equal(recipe.nutrition?.calories, 260);
    assert.equal(recipe.nutrition.macros.protein, 23.7);
  });

  test("modelPer100g: per 100 g, and nothing for missing or impossible numbers", () => {
    assert.deepEqual(modelPer100g({ kcal: 216, protein: 23.7, carbs: 4.2, fat: 13 }, 150), { calories: 144, protein: 15.8, carbs: 2.8, fat: 8.7 });
    assert.deepEqual(modelPer100g({ protein: 10, carbs: 10, fat: 0 }, 100), { calories: 80, protein: 10, carbs: 10, fat: 0 });
    assert.equal(modelPer100g({ kcal: 100, protein: 5 }, 100), null);
    assert.equal(modelPer100g({ kcal: 100, protein: 60, carbs: 60, fat: 0 }, 100), null);
    assert.equal(modelPer100g({ kcal: 2000, protein: 0, carbs: 0, fat: 10 }, 100), null);
    assert.equal(modelPer100g({ kcal: 10, protein: 1, carbs: 1, fat: 0 }, 0), null);
  });

  test("a craving is never a stand-in dish: no model, a failed model or no food is an error", async () => {
    const isCode = (code: string) => (err: unknown) => err instanceof ApiError && err.code === code;
    const offline = createRecipeService({ ai: { json: () => Promise.resolve(tofuReply) }, cache: memoryCache() });
    await assert.rejects(offline.cravingRecipe({ prompt: "masala dosa" }, { allowModel: false }), (err: unknown) => isCode("forbidden")(err) && (err as Error).message.includes("Ripe Pro"));

    const broken = createRecipeService({ ai: { json: () => Promise.reject(new Error("socket hang up")) }, cache: memoryCache() });
    await assert.rejects(broken.cravingRecipe({ prompt: "masala dosa" }), isCode("ai_unavailable"));

    const limited = createRecipeService({ ai: { json: () => Promise.resolve(tofuReply) }, cache: memoryCache() });
    await assert.rejects(
      limited.cravingRecipe({ prompt: "masala dosa" }, { beforeModelCall: () => { throw new ApiError("rate_limited", "Slow down"); } }),
      isCode("rate_limited"),
    );

    const notFood = createRecipeService({ ai: { json: () => Promise.resolve({ name: "", prepMinutes: 0, cookMinutes: 0, ingredients: [], steps: ["-"], tips: [] }) }, cache: memoryCache() });
    await assert.rejects(notFood.cravingRecipe({ prompt: "how are you" }), isCode("not_food"));
  });

  test("an import reads pasted ingredient lines without the model, and promotes at >= 3 ratings >= 4.0", async () => {
    const service = createRecipeService({ ai: { json: () => Promise.resolve(null) }, cache: memoryCache() });
    const imported = await service.importRecipeFromUrl(
      { rawText: "High Protein Paneer Tikka\n150 g paneer\n80 g bell pepper\n1 tsp ghee", targetCalories: 400 },
      { allowModel: false },
    );
    assert.ok("recipe" in imported);
    assert.equal(imported.recipe.source, "imported");
    assert.ok(imported.recipe.ingredients.length >= 3);
    await assert.rejects(service.importRecipeFromUrl({ rawText: "my favourite dish" }, { allowModel: false }), (err: unknown) => err instanceof ApiError && err.code === "forbidden");

    await service.rateRecipe({ recipeId: imported.recipe.id, rating: 4.5 });
    const r2 = await service.rateRecipe({ recipeId: imported.recipe.id, rating: 4 });
    assert.equal(r2.source, "imported");
    const r3 = await service.rateRecipe({ recipeId: imported.recipe.id, rating: 4 });
    assert.equal(r3.ratingCount, 3);
    assert.ok(r3.averageRating >= 4.0);
    assert.equal(r3.source, "community_verified");
  });

  test("a model recipe is cached and served again without another call", async () => {
    let calls = 0;
    const service = createRecipeService({
      ai: {
        json: () => {
          calls++;
          return Promise.resolve({
            name: "Masala Dosa with Sambar",
            prepMinutes: 10,
            cookMinutes: 15,
            ingredients: [
              { name: "dosa batter", quantity: 150, unit: "g", gramsEstimate: 150, scalingType: "linear", allergens: [] },
              { name: "sambar", quantity: 150, unit: "ml", gramsEstimate: 150, scalingType: "linear", allergens: [] },
            ],
            steps: ["Spread batter on hot tawa.", "Serve crisp dosa with warm sambar."],
            tips: ["Use minimal oil on a seasoned cast-iron tawa."],
          });
        },
      },
      cache: memoryCache(),
    });

    await assert.rejects(service.cravingRecipe({ prompt: "masala dosa", dietaryPreference: "vegetarian" }, { allowModel: false }));
    assert.equal(calls, 0);

    const modelCraving = await service.cravingRecipe({ prompt: "masala dosa", dietaryPreference: "vegetarian" });
    assert.equal(modelCraving.generatedByModel, true);
    assert.equal(modelCraving.recipe.name, "Masala Dosa with Sambar");
    assert.equal(calls, 1);

    const cachedCraving = await service.cravingRecipe({ prompt: "masala dosa", dietaryPreference: "vegetarian" }, { allowModel: false });
    assert.equal(cachedCraving.recipe.name, "Masala Dosa with Sambar");
    assert.equal(calls, 1);
  });

  test("seasonal drops validate foodId and budget bounds and reject invalid Gemini outputs", async () => {
    const res = await generateVerifiedSeasonalDrops({
      month: 12,
      maxCostInr: 120,
      count: 20,
      resolveFood: (q) =>
        q === "mystery_powder"
          ? null
          : {
              foodId: `ifct_${q.replace(/\s+/g, "_")}`,
              name: q,
              macrosPer100g: { calories: 160, protein: 16, carbs: 8, fat: 6 },
            },
      ai: {
        json: () =>
          Promise.resolve({
            recipes: [
              {
                name: "Winter Methi Paneer Bhurji",
                mealTimes: ["lunch", "dinner"],
                ingredients: [
                  { name: "paneer", grams: 100 },
                  { name: "palak", grams: 80 },
                ],
              },
              {
                name: "Unverified Mystery Bowl",
                mealTimes: ["lunch"],
                ingredients: [{ name: "mystery_powder", grams: 50 }],
              },
              {
                name: "Overpriced Whey Shake",
                mealTimes: ["snack"],
                ingredients: [{ name: "whey isolate", grams: 120 }],
              },
            ],
          }),
      },
    });
    assert.equal(res.generatedByModel, true);
    assert.equal(res.drops.length, 20);
    assert.equal(res.drops[0].name, "Winter Methi Paneer Bhurji");
    assert.equal(res.drops[0].foodId, "ifct_paneer");
    assert.equal(res.rejected.length, 2);
    assert.ok(res.rejected.some((r) => r.reason.startsWith("unverified_food_id")));
    assert.ok(res.rejected.some((r) => r.reason.startsWith("over_budget")));
  });
});

describe("recipe URL import safety", () => {
  const service = (fetchPage: (url: string) => Promise<string>) =>
    createRecipeService({ ai: { json: () => Promise.resolve(null) }, cache: memoryCache(), fetchPage });
  const badRequest = (err: unknown) => err instanceof ApiError && err.code === "bad_request";

  test("rejects private and numeric-IP URLs before fetching", async () => {
    let fetched = 0;
    const s = service(() => {
      fetched++;
      return Promise.resolve("");
    });
    for (const url of ["http://169.254.169.254/latest/meta-data/", "http://2130706433/", "http://[::ffff:127.0.0.1]/"]) {
      await assert.rejects(s.importRecipeFromUrl({ url }, { allowModel: false }), badRequest, url);
    }
    assert.equal(fetched, 0);
  });

  test("a page blocked at fetch time (redirect or DNS) is a bad request, not an empty page", async () => {
    const s = service(() => Promise.reject(new UnsafeUrlError("evil.test resolves to a private address")));
    await assert.rejects(
      s.importRecipeFromUrl({ url: "https://evil.test/recipe" }, { allowModel: false }),
      (err: unknown) => badRequest(err) && (err as Error).message.includes('private'),
    );
  });

  test("reads the fetched page", async () => {
    const s = service(() => Promise.resolve("<title>Paneer Bhurji</title><p>200 g paneer, 1 onion, 1 tsp oil</p>"));
    const res = await s.importRecipeFromUrl({ url: "https://example.com/bhurji" }, { allowModel: false });
    assert.ok("recipe" in res);
    assert.equal(res.recipe.source, "imported");
  });
});

describe("recipe rating safety", () => {
  const ratings = async (ips: string[]) => {
    const cache = memoryCache();
    const service = createRecipeService({ ai: { json: () => Promise.resolve(null) }, cache });
    const results: Awaited<ReturnType<typeof service.rateRecipe>>[] = [];
    for (const clientIp of ips) results.push(await service.rateRecipe({ recipeId: "r1", rating: 5 }, { clientIp }));
    return results;
  };

  test("one rating per address per recipe", async () => {
    const results = await ratings(["1.1.1.1", "1.1.1.1", "1.1.1.1"]);
    assert.deepEqual(
      results.map((r) => [r.ratingCount, r.source]),
      [
        [1, "imported"],
        [1, "imported"],
        [1, "imported"],
      ],
    );
  });

  test("different addresses rate independently; repeats are idempotent", async () => {
    const results = await ratings(["1.1.1.1", "2.2.2.2", "3.3.3.3", "2.2.2.2"]);
    assert.deepEqual(results.map((r) => [r.ratingCount, r.source]), [
      [1, "imported"],
      [2, "imported"],
      [3, "community_verified"],
      [3, "community_verified"],
    ]);
  });
});

describe("usualDish (the real thing behind a craving)", () => {
  test("keeps a believable estimate above the lighter version, rounded", () => {
    assert.deepEqual(usualDish({ usualCalories: 718, usualServing: "1 restaurant plate" }, 540), {
      usual: { calories: 720, serving: "1 restaurant plate" },
    });
  });

  test("drops estimates that are missing, absurd or not heavier", () => {
    assert.deepEqual(usualDish({}, 540), {});
    assert.deepEqual(usualDish({ usualCalories: "lots" }, 540), {});
    assert.deepEqual(usualDish({ usualCalories: 9000 }, 540), {});
    assert.deepEqual(usualDish({ usualCalories: 560 }, 540), {});
  });

  test("names a serving when the model left it out", () => {
    assert.deepEqual(usualDish({ usualCalories: 800, usualServing: "  " }, 500), { usual: { calories: 800, serving: "1 serving" } });
  });
});

describe("free-form recipe diet prompts (ISSUE-0078)", () => {
  test("craving and import prompts allow meat/fish for non-veg while keeping strict rules for others", () => {
    const nonVeg = cravingRecipePrompt({
      prompt: "chicken biryani",
      diet: "std",
      dietaryPreference: "none",
      kitchen: ["stove"],
      allergies: [],
    });
    assert.doesNotMatch(nonVeg, /Add no meat, poultry, fish/i);
    assert.match(nonVeg, /No dietary restriction/i);

    const veg = cravingRecipePrompt({
      prompt: "biryani",
      diet: "std",
      dietaryPreference: "vegetarian",
      kitchen: ["stove"],
      allergies: [],
    });
    assert.match(veg, /VEGETARIAN: no meat, poultry, fish, seafood or eggs/i);

    const egg = importRecipeTextPrompt({
      rawText: "2 eggs, onion, tomato",
      diet: "std",
      dietaryPreference: "eggetarian",
      allergies: [],
    });
    assert.match(egg, /EGGETARIAN: no meat, poultry, fish or seafood/i);

    const plan = mealRecipeUserPrompt({
      name: "Dal Rice",
      foods: [{ name: "dal", grams: 150 }],
      diet: "std",
      kitchen: ["stove"],
      allergies: [],
    });
    assert.match(plan, /Add no meat, poultry, fish, seafood or eggs beyond the foods listed/i);
  });
});

describe("recipe cook-time alignment (ISSUE-0083)", () => {
  test("recipe() harmonizes library prep+cook minutes with mealMinutes from cookTime", async () => {
    const cache = memoryCache();
    const service = createRecipeService({
      cache,
      ai: {
        json: () =>
          Promise.resolve({
            prepMinutes: 20,
            cookMinutes: 35,
            ingredients: [{ name: "chickpeas", quantity: 60, unit: "g", food: 1 }],
            steps: ["Cook chole."],
            tips: [],
          }),
      },
    });
    const foods = [
      { name: "Chole Masala (Chickpeas Curry)", grams: 200 },
      { name: "Steamed White Rice (Sona Masoori)", grams: 150 },
    ];
    const served = await service.recipe({
      meal: { name: "Chole with Rice", foods },
      dietaryPreference: "vegetarian",
      allergies: [],
    });
    const expected = mealMinutes(foods.map((f) => foodMinutes({ name: f.name, category: "grain" }, true)));
    assert.equal(served.prepMinutes + served.cookMinutes, expected.total);
  });
});

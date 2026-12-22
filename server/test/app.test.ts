import assert from "node:assert/strict";
import { describe, test } from "node:test";
import type { DietPlan } from "../../shared/plans";
import { baseRecipeKey, DEFAULT_RECIPE_KITCHEN, recipeFoods } from "../src/plans/recipes/recipeKey";
import { recipeLibrary } from "../src/plans/recipes/recipeLibrary";
import { generateMealPlan } from "../src/plans/mealPlan";
import { makeMealSwaps, makeWorkoutPlan } from "../src/plans/engine";
import { TOLERANCE } from "../src/plans/engine/mealEngine";
import { fakeAi, makeServer } from "./helpers";
import { mealMatrix, workoutMatrix } from "./planMatrix";

describe("meal analysis", () => {
  test("a typed description resolves Indian foods to IFCT/INDB and others to FDC", async () => {
    const server = await makeServer();
    const res = await server.call("POST", "/v1/analyze/text", {
      body: { description: "2 eggs, 1 cup of white rice, 2 roti, palak paneer and grilled chicken breast" },
    });
    assert.equal(res.status, 200);
    const byName = Object.fromEntries(
      (res.json.items as { name: string; foodIdentity: { source: string; id: string | number } }[]).map((i) => [
        i.name,
        i.foodIdentity,
      ])
    );
    assert.deepEqual(byName["Egg, whole, cooked, hard-boiled"], { source: "fdc", id: 173424, dataType: "Legacy" }, JSON.stringify(byName));
    assert.deepEqual(byName["Boiled rice (Uble chawal)"], { source: "indb", id: "indb:ASC113" });
    assert.deepEqual(byName["Chapati/Roti"], { source: "indb", id: "indb:ASC096" });
    assert.deepEqual(byName["Spinach paneer (Palak paneer)"], { source: "indb", id: "indb:ASC215" });
    assert.ok(Object.values(byName).some((identity) => identity.source === "fdc"), "chicken breast from FDC");
    for (const item of res.json.items) {
      assert.ok(item.macrosPer100g.calories > 0);
      assert.ok(item.nutrientsPer100g.protein.leucine > 0, `${String(item.name)} has leucine`);
      assert.ok(item.grams > 0);
    }
    assert.deepEqual(res.json.unmatched, []);
    await server.close();
  });

  test("black coffee, butter naan and whisky resolve to themselves", async () => {
    const server = await makeServer();
    const res = await server.call("POST", "/v1/analyze/text", {
      body: { description: "1 banana, black coffee, 1 butter naan, 1 whisky" },
    });
    assert.equal(res.status, 200);
    const items = res.json.items as { name: string; grams: number; macrosPer100g: { calories: number } }[];
    const summary = items.map((i) => `${i.name} ${String(i.grams)}g ${String(i.macrosPer100g.calories)}kcal/100g`).join("; ");
    const named = (re: RegExp) => items.find((i) => re.test(i.name));
    assert.ok(!named(/blackberr/i), summary);
    assert.ok(!named(/^butter,/i), summary);
    assert.ok(named(/naan/i), summary);
    assert.ok((named(/coffee/i)?.macrosPer100g.calories ?? 99) < 5, summary);
    // The spirit, not a whiskey sour.
    assert.ok((named(/distilled/i)?.macrosPer100g.calories ?? 0) > 200, summary);
    assert.deepEqual(res.json.unmatched, []);
    await server.close();
  });

  test("a typed piece count uses the food table's piece weight", async () => {
    const server = await makeServer();
    const res = await server.call("POST", "/v1/analyze/text", {
      body: { description: "2 dosa and 150g sambar" },
    });
    assert.equal(res.status, 200);
    const grams = Object.fromEntries((res.json.items as { name: string; grams: number }[]).map((i) => [i.name, i.grams]));
    assert.deepEqual(grams, { "Plain dosa": 72, Sambar: 150 });
    await server.close();
  });

  test("a food no table has is reported as unmatched, not estimated", async () => {
    const server = await makeServer();
    const res = await server.call("POST", "/v1/analyze/text", {
      body: { description: "zzqx frobnicated wibble" },
    });
    assert.equal(res.status, 200);
    assert.equal(res.json.items.length, 0);
    assert.deepEqual(res.json.unmatched, ["zzqx frobnicated wibble"]);
    await server.close();
  });

  test("a message for the coach is refused, not logged as a food", async () => {
    const ai = fakeAi();
    const server = await makeServer(ai);
    for (const description of ["my knee hurts", "I want to lose weight", "tell me about creatine"]) {
      const res = await server.call("POST", "/v1/analyze/text", { body: { description } });
      assert.equal(res.status, 422, description);
      assert.equal(res.json.error.code, "not_food");
    }
    assert.equal(ai.prompts.length, 0);
    await server.close();
  });

  test("text the model says isn't food is refused", async () => {
    const server = await makeServer(fakeAi([{ isFood: false, items: [] }]));
    const res = await server.call("POST", "/v1/analyze/text", { body: { description: "zzqx frobnicated wibble" } });
    assert.equal(res.status, 422);
    assert.equal(res.json.error.code, "not_food");
    await server.close();
  });

  test("analyze/text with allowModel: false never calls the AI model", async () => {
    let aiCalls = 0;
    const server = await makeServer({
      json() {
        aiCalls++;
        return Promise.resolve({ isFood: false, items: [] });
      },
    });
    const res = await server.call("POST", "/v1/analyze/text", {
      body: { description: "zzqx frobnicated wibble", allowModel: false },
    });
    assert.equal(res.status, 200);
    assert.equal(aiCalls, 0);
    assert.deepEqual(res.json.items, []);
    await server.close();
  });

  test("one loosely matching word in a sentence isn't a food", async () => {
    const server = await makeServer();
    const res = await server.call("POST", "/v1/analyze/text", { body: { description: "knee wobble yesterday" } });
    assert.deepEqual(res.json.items, []);
    await server.close();
  });

  test("a correction swaps one food for another", async () => {
    const server = await makeServer();
    const res = await server.call("POST", "/v1/analyze/correct", {
      body: { items: [{ name: "chicken breast", grams: 150 }], correction: "it's not chicken, it's tofu" },
    });
    assert.equal(res.status, 200);
    assert.equal(res.json.items.length, 1);
    assert.match(res.json.items[0].name.toLowerCase(), /tofu/);
    assert.equal(res.json.items[0].grams, 150);
    await server.close();
  });

  test("a photo's foods picked from the Indian list resolve to those exact entries", async () => {
    const ai = fakeAi([
      {
        name: "rajma chawal",
        items: [
          { id: "indb:ASC165", name: "rajma curry", grams: 180 },
          { id: "indb:ASC113", name: "rice", grams: 200 },
          { id: "indb:NOPE", name: "kidney beans", grams: 10 },
          { id: "indb:ASC096", name: "roti", pieces: 3 },
        ],
        alternatives: [],
        confidence: 0.9,
      },
    ]);
    const server = await makeServer(ai);
    const form = new FormData();
    form.append("photo", new File([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], "meal.jpg", { type: "image/jpeg" }));

    const res = await server.call("POST", "/v1/analyze/photo", { body: form });
    assert.equal(res.status, 200, JSON.stringify(res.json));
    const ids = (res.json.items as { foodIdentity: { id: string }; grams: number }[]).map((i) => [i.foodIdentity.id, i.grams]);
    assert.deepEqual(ids.slice(0, 2), [
      ["indb:ASC165", 180],
      ["indb:ASC113", 200],
    ]);
    // An id not in the list falls back to resolving the name.
    assert.equal(res.json.items.length, 4);
    // Pieces become grams with INDB's piece weight: 3 roti x 36 g.
    assert.deepEqual(ids[3], ["indb:ASC096", 108]);
    assert.match(ai.prompts[0], /indb:ASC096 \| Chapati\/Roti \(1 chapati = 36 g\)/);
    await server.close();
  });

  test("a photo is stored with its recognized foods", async () => {
    const ai = fakeAi([
      {
        name: "eggs and toast",
        items: [{ name: "fried egg", grams: 100 }, { name: "white bread", grams: 60 }],
        alternatives: ["omelette", "eggs and toast"],
        confidence: 0.8,
      },
    ]);
    const server = await makeServer(ai);
    const form = new FormData();
    form.append("photo", new File([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], "meal.jpg", { type: "image/jpeg" }));

    const res = await server.call("POST", "/v1/analyze/photo", { body: form });
    assert.equal(res.status, 200, JSON.stringify(res.json));
    assert.equal(res.json.name, "Eggs And Toast");
    assert.equal(res.json.items.length, 2);
    assert.deepEqual(res.json.alternatives.map((a: { label: string }) => a.label), ["omelette"]);

    const photo = await server.app.request(`/v1/photos/${res.json.photoId}`);
    assert.equal(photo.status, 200);
    assert.equal(photo.headers.get("content-type"), "image/jpeg");
    await server.close();
  });

  test("photo analysis reports a typed 503 when the model is down", async () => {
    const server = await makeServer(fakeAi());
    const form = new FormData();
    form.append("photo", new File([new Uint8Array([1, 2, 3])], "meal.jpg", { type: "image/jpeg" }));
    const res = await server.call("POST", "/v1/analyze/photo", { body: form });
    assert.equal(res.status, 503);
    assert.equal(res.json.error.code, "ai_unavailable");
    await server.close();
  });
});

describe("plans", () => {
  test("a meal plan is made by the rules engine", async () => {
    const server = await makeServer(fakeAi());
    const res = await server.call("POST", "/v1/plans/meal", {
      body: {
        locale: { countryCode: "IN", currencySymbol: "₹", isIndianRegion: true },
        dietaryPreference: "vegetarian",
        allergies: ["peanuts"],
        monthlyBudget: "moderate",
        mealsPerDay: 3,
        targetCalories: 2200,
      },
    });
    assert.equal(res.status, 200, JSON.stringify(res.json));
    const plan = res.json.plan;
    // A week by weekday, each day within 5% of the calories.
    assert.equal(plan.days.length, 7);
    for (const day of plan.days) {
      assert.equal(day.meals.length, 3);
      assert.ok(Math.abs(day.totalCalories - 2200) / 2200 <= TOLERANCE.kcal, String(day.totalCalories));
    }
    assert.match(plan.budgetAnalysis.estimatedMonthlyTotal, /₹/);
    assert.deepEqual(plan.generator, { engine: "rules", version: plan.generator.version, variant: 0 });
    await server.close();
  });

  test("a five-meal day has two different snacks around lunch and still hits its calories", async () => {
    const server = await makeServer(fakeAi());
    const res = await server.call("POST", "/v1/plans/meal", {
      body: {
        locale: { countryCode: "IN", currencySymbol: "₹", isIndianRegion: true },
        dietaryPreference: "vegetarian",
        allergies: [],
        monthlyBudget: "moderate",
        mealsPerDay: 5,
        targetCalories: 3000,
      },
    });
    assert.equal(res.status, 200, JSON.stringify(res.json));
    const plan = res.json.plan as DietPlan;
    // A week by default: seven days, each with five meals.
    assert.equal(plan.days.length, 7);
    for (const day of plan.days) {
      assert.deepEqual(day.meals.map((m) => m.mealType), ["breakfast", "snack", "lunch", "snack", "dinner"]);
      const snacks = [day.meals[1], day.meals[3]].map((m) => m.foods.map((f) => f.name).sort().join("|"));
      assert.notEqual(snacks[0], snacks[1]);
      assert.ok(Math.abs(day.totalCalories - 3000) / 3000 <= TOLERANCE.kcal, String(day.totalCalories));
    }
    await server.close();
  });

  test("a plan meal's recipe is written once for everyone and scaled to each portion", async () => {
    const recipeReply = {
      prepMinutes: 10,
      cookMinutes: "25",
      ingredients: [
        { name: "moong dal", quantity: 60, unit: "g", food: 1, allergens: [] },
        { name: "atta", quantity: "60", unit: "g", food: 2, allergens: ["gluten"] },
        { name: "ghee", amount: "1 tsp", food: 0, allergens: ["dairy"] },
        "salt",
        { quantity: 1 },
      ],
      steps: ["Rinse the dal.", "  ", "Cook the dal in a covered pot for 25 minutes."],
      tips: ["Soak overnight to cook faster."],
    };
    const ai = fakeAi([recipeReply]);
    const server = await makeServer(ai);
    const body = {
      meal: { name: "Moong dal with roti", mealType: "lunch", foods: [{ name: "Roti", grams: 80 }, { name: "moong dal (cooked)", grams: 200 }] },
      dietaryPreference: "jain",
      allergies: ["peanuts"],
      appliances: ["induction", "mixer_grinder"],
    };

    const res = await server.call("POST", "/v1/plans/meal/recipe", { body });
    assert.equal(res.status, 200, JSON.stringify(res.json));
    assert.deepEqual(res.json.recipe, {
      prepMinutes: 10,
      cookMinutes: 25,
      ingredients: [
        { name: "moong dal", amount: "60 g", foodId: "indb:ASC151", scalingType: "linear" },
        { name: "atta", amount: "60 g", foodId: "ifct:A019", scalingType: "linear" },
        { name: "ghee", amount: "1 tsp", foodId: "fdc_171314", scalingType: "sublinear" },
        { name: "salt", amount: "", foodId: "fdc_324860", scalingType: "discrete" },
      ],
      steps: ["Rinse the dal.", "Cook the dal in a covered pot for 25 minutes."],
      tips: ["Soak overnight to cook faster."],
    });
    const [recipePrompt] = ai.prompts;
    assert.match(recipePrompt, /1\. moong dal \(cooked\): 200 g\n2\. roti: 80 g/);
    assert.match(recipePrompt, /ONLY: a stove \(gas or induction\), mixer grinder/);
    assert.match(recipePrompt, /JAIN/);
    assert.match(recipePrompt, /STRICT ALLERGIES: completely exclude peanut/);
    assert.match(recipePrompt, /Write in English/);

    const bigger = {
      ...body,
      meal: { ...body.meal, foods: [{ name: "roti", grams: 120 }, { name: "Moong dal (cooked)", grams: 300 }] },
      allergies: ["eggs"],
      appliances: ["induction", "mixer_grinder", "fridge", "microwave"],
    };
    const again = await server.call("POST", "/v1/plans/meal/recipe", { body: bigger });
    assert.equal(again.status, 200, JSON.stringify(again.json));
    assert.deepEqual(again.json.recipe.ingredients, [
      { name: "moong dal", amount: "90 g", foodId: "indb:ASC151", scalingType: "linear" },
      { name: "atta", amount: "90 g", foodId: "ifct:A019", scalingType: "linear" },
      { name: "ghee", amount: "1¼ tsp", foodId: "fdc_171314", scalingType: "sublinear" },
      { name: "salt", amount: "", foodId: "fdc_324860", scalingType: "discrete" },
    ]);
    assert.deepEqual(again.json.recipe.steps, ["Rinse the dal.", "Cook the dal in a covered pot for 25 minutes."]);
    assert.equal(ai.prompts.length, 1);

    // The recipe has ghee: a lactose allergy needs its own recipe (the model is down, so it says so).
    const lactose = await server.call("POST", "/v1/plans/meal/recipe", {
      body: { ...bigger, allergies: ["lactose"] },
    });
    assert.equal(lactose.status, 503);
    assert.equal(ai.prompts.length, 2);
    assert.match(ai.prompts[1], /STRICT ALLERGIES: completely exclude dairy/);

    // A kitchen that changes the method is a different recipe.
    const other = await server.call("POST", "/v1/plans/meal/recipe", {
      body: { ...bigger, appliances: ["gas_stove", "pressure_cooker"] },
    });
    assert.equal(other.status, 503);
    assert.equal(ai.prompts.length, 3);
    await server.close();
  });

  test("a prebuilt recipe is served without the model", async () => {
    const ai = fakeAi();
    const foods = recipeFoods([{ name: "Poha", grams: 200 }]);
    const library = recipeLibrary({
      recipes: {
        [baseRecipeKey("std", DEFAULT_RECIPE_KITCHEN, foods)]: {
          foods,
          recipe: {
            prepMinutes: 5,
            cookMinutes: 10,
            ingredients: [{ name: "thick poha", quantity: 50, unit: "g", kind: "metric", food: 0, allergens: [] }],
            steps: ["Rinse the poha."],
            tips: [],
          },
        },
      },
    });
    const server = await makeServer(ai, { recipeLibrary: library });
    const res = await server.call("POST", "/v1/plans/meal/recipe", {
      body: { meal: { name: "Poha", foods: [{ name: "poha", grams: 300 }] }, dietaryPreference: "none", allergies: [] },
    });
    assert.equal(res.status, 200, JSON.stringify(res.json));
    assert.deepEqual(res.json.recipe.ingredients, [{ name: "thick poha", amount: "75 g" }]);
    assert.equal(ai.prompts.length, 0);
    await server.close();
  });

  test("a recipe reply without steps is not passed on", async () => {
    const server = await makeServer(fakeAi([{ ingredients: [{ name: "rice", amount: "60 g" }], steps: [] }]));
    const res = await server.call("POST", "/v1/plans/meal/recipe", {
      body: { meal: { name: "Rice", foods: [{ name: "rice", grams: 150 }] }, dietaryPreference: "none", allergies: [] },
    });
    assert.equal(res.status, 503);
    await server.close();
  });

  test("Sunday batch-prep timeline synthesizes core cooked meals once per week and caches the schedule", async () => {
    const ai = fakeAi([
      {
        totalMinutes: 70,
        summary: "One parallel 70-min Sunday cook session for dal tadka and paneer bhurji base.",
        steps: [
          {
            windowLabel: "0–20 min",
            startMinute: 0,
            endMinute: 20,
            station: "Pressure cooker + Prep counter",
            title: "Cook base dal & prep aromatics",
            detail: "Pressure-cook toor dal while dicing onions and tomatoes for both bases.",
          },
          {
            windowLabel: "20–70 min",
            startMinute: 20,
            endMinute: 70,
            station: "Stove",
            title: "Tadka & portion Paneer bhurji",
            detail: "Finish tempered dal and sauté paneer mix for 3 days.",
          },
        ],
        storageTips: ["Refrigerate cooled boxes at 4°C for up to 4 days."],
      },
    ]);
    const server = await makeServer(ai);
    const body = {
      meals: [
        {
          name: "Dal Tadka & Roti",
          mealType: "lunch",
          days: 4,
          foods: [
            { name: "toor dal", grams: 150 },
            { name: "roti", grams: 80 },
          ],
        },
        {
          name: "Paneer Bhurji",
          mealType: "dinner",
          days: 3,
          foods: [{ name: "paneer", grams: 150 }],
        },
      ],
      dietaryPreference: "vegetarian",
    };

    const first = await server.call("POST", "/v1/plans/prep/batch", { body });
    assert.equal(first.status, 200, JSON.stringify(first.json));
    assert.equal(first.json.timeline.totalMinutes, 70);
    assert.equal(first.json.timeline.steps.length, 2);
    assert.equal(ai.prompts.length, 1);

    const second = await server.call("POST", "/v1/plans/prep/batch", {
      body: { ...body, meals: [...body.meals].reverse() },
    });
    assert.equal(second.status, 200, JSON.stringify(second.json));
    assert.equal(second.json.timeline.totalMinutes, 70);
    assert.equal(ai.prompts.length, 1);
    await server.close();
  });

  test("a meal swap offers different meals of about the same size, within the diet", async () => {
    const server = await makeServer(fakeAi());
    const preferences = {
      locale: { countryCode: "IN", currencySymbol: "₹", isIndianRegion: true },
      dietaryPreference: "vegetarian",
      allergies: ["peanuts"],
      monthlyBudget: "moderate",
    };
    const planRes = await server.call("POST", "/v1/plans/meal", {
      body: { ...preferences, mealsPerDay: 3, targetCalories: 2200 },
    });
    const meal = planRes.json.plan.days[1].meals[1];
    assert.ok(meal.foods.every((f: { aisle?: string }) => typeof f.aisle === "string"));

    const res = await server.call("POST", "/v1/plans/meal/swap", {
      body: { ...preferences, meal, slotIndex: 1, mealsPerDay: 3, weekday: 1 },
    });
    assert.equal(res.status, 200, JSON.stringify(res.json));
    const alternatives = res.json.alternatives as { id: string; name: string; totalCalories: number; foods: { name: string }[] }[];
    assert.ok(alternatives.length >= 2, `only ${alternatives.length} alternatives`);

    const signature = (foods: { name: string }[]) => foods.map((f) => f.name).sort().join("|");
    const signatures = new Set(alternatives.map((a) => signature(a.foods)));
    assert.equal(signatures.size, alternatives.length, "alternatives repeat");
    assert.ok(!signatures.has(signature(meal.foods)), "the meal itself was offered");
    for (const alt of alternatives) {
      assert.ok(Math.abs(alt.totalCalories - meal.totalCalories) / meal.totalCalories <= TOLERANCE.kcal, `${alt.totalCalories} vs ${meal.totalCalories}`);
      assert.ok(!alt.foods.some((f) => /chicken|fish|egg|mutton|peanut/i.test(f.name)), `${alt.name}: ${alt.foods.map((f) => f.name).join(", ")}`);
      assert.notEqual(alt.id, meal.id);
    }
    await server.close();
  });

  test("a missing food can be requested", async () => {
    const server = await makeServer(fakeAi());
    const res = await server.call("POST", "/v1/foods/requests", {
      body: { name: "Thalipeeth", note: "Maharashtrian multigrain flatbread" },
    });
    assert.equal(res.status, 204);
    const empty = await server.call("POST", "/v1/foods/requests", { body: { name: "  " } });
    assert.equal(empty.status, 400);
    await server.close();
  });

  test("plans never call the model", async () => {
    const ai = fakeAi([{ days: [{ name: "Day 1", focus: "Full body", exercises: [{ name: "Squat", sets: 3, reps: "5", restSeconds: 120 }] }] }]);
    const server = await makeServer(ai);
    const workout = await server.call("POST", "/v1/plans/workout", { body: { daysPerWeek: 3 } });
    assert.equal(workout.status, 200);
    assert.equal(workout.json.plan.generator.engine, "rules");
    const meal = await server.call("POST", "/v1/plans/meal", {
      body: { locale: { countryCode: "IN", currencySymbol: "₹", isIndianRegion: true }, dietaryPreference: "none", allergies: [], monthlyBudget: "moderate", variant: 2 },
    });
    assert.equal(meal.status, 200, JSON.stringify(meal.json));
    assert.equal(meal.json.plan.generator.variant, 2);
    assert.equal(ai.prompts.length, 0);
    await server.close();
  });

  test("a meal plan leaves out the foods the user doesn't want", async () => {
    const body = {
      locale: { countryCode: "IN", currencySymbol: "₹", isIndianRegion: true },
      culinaryPreference: "indian",
      dietaryPreference: "vegetarian",
      allergies: [],
      monthlyBudget: "moderate",
      avoidFoods: ["paneer", "Soya"],
    };
    const rules = await makeServer(fakeAi());
    const res = await rules.call("POST", "/v1/plans/meal", { body });
    assert.equal(res.status, 200, JSON.stringify(res.json));
    const names = (res.json.plan as DietPlan).days.flatMap((d) => d.meals.flatMap((m) => m.foods.map((f) => f.name)));
    assert.ok(!names.some((n) => /paneer|soya/i.test(n)), names.join(", "));
    await rules.close();
  });

  test("the server's meal and workout endpoints match the rules engine", async () => {
    // Ids and the timestamp differ by design; everything else must match.
    const content = (value: unknown): unknown =>
      JSON.parse(JSON.stringify(value, (key, v: unknown) => (key === "id" || key === "createdAt" ? undefined : v)));
    const device = { newId: () => "x", now: () => 0 };
    const currentMonth = new Date().getMonth() + 1;
    const server = await makeServer(fakeAi());

    const meals = mealMatrix();
    const sample = meals.filter((_, i) => i % Math.ceil(meals.length / 25) === 0);
    for (const request of sample) {
      const res = await server.call("POST", "/v1/plans/meal", { body: request });
      assert.equal(res.status, 200, JSON.stringify(res.json));
      assert.deepEqual(
        content(res.json.plan),
        content(generateMealPlan({ ...request, month: request.month ?? currentMonth }, device)),
      );
    }

    const plan = generateMealPlan({ ...sample[0], month: sample[0].month ?? currentMonth }, device);
    const swap = { ...sample[0], meal: plan.days[0].meals[0], slotIndex: 0, mealsPerDay: plan.days[0].meals.length };
    const swaps = await server.call("POST", "/v1/plans/meal/swap", { body: swap });
    assert.equal(swaps.status, 200, JSON.stringify(swaps.json));
    assert.deepEqual(content(swaps.json.alternatives), content(makeMealSwaps(swap, device)));

    const workouts = workoutMatrix();
    for (const { request } of workouts.filter((_, i) => i % Math.ceil(workouts.length / 20) === 0)) {
      const res = await server.call("POST", "/v1/plans/workout", { body: request });
      assert.equal(res.status, 200, JSON.stringify(res.json));
      assert.deepEqual(content(res.json.plan), content(makeWorkoutPlan(request).plan));
    }
    await server.close();
  });

  test("a workout plan is made by the rules engine", async () => {
    const server = await makeServer(fakeAi());
    const res = await server.call("POST", "/v1/plans/workout", {
      body: { daysPerWeek: 4, equipment: ["bodyweight"], sessionMinutes: 40 },
    });
    assert.equal(res.status, 200);
    assert.equal(res.json.plan.days.length, 4);
    assert.equal(res.json.plan.generator.engine, "rules");
    assert.ok(res.json.plan.notes.includes("bodyweight only"));
    await server.close();
  });
});

describe("ai features (unlocked without account)", () => {
  test("weekly check-in narrator uses model and falls back cleanly on outage", async () => {
    let aiCalls = 0;
    const server = await makeServer({
      json: () => {
        aiCalls++;
        return Promise.resolve({ narrative: "Your trend weight hit 76.4 kg with 1790 kcal daily target." });
      },
    });
    const summary = {
      status: "calibrated" as const,
      previous_tdee: 2450,
      new_tdee: 2340,
      delta_tdee: -110,
      trend_weight_kg: 76.4,
      weekly_rate_kg: -0.32,
      goal_rate_kg: -0.5,
      new_daily_targets: { kcal: 1790, protein_g: 155, carbs_g: 165, fat_g: 56 },
    };

    const res = await server.call("POST", "/v1/nutrition/checkin/narrate", { body: { summary } });
    assert.equal(res.status, 200);
    assert.equal(res.json.generatedByModel, true);
    assert.equal(aiCalls, 1);
    assert.match(res.json.narrative, /1790/);
    // Pounds are their own text, not the cached kilograms.
    await server.call("POST", "/v1/nutrition/checkin/narrate", { body: { summary, unit: "lbs" } });
    assert.equal(aiCalls, 2);
    await server.close();

    const offlineServer = await makeServer(fakeAi());
    const fallbackRes = await offlineServer.call("POST", "/v1/nutrition/checkin/narrate", { body: { summary } });
    assert.equal(fallbackRes.status, 200);
    assert.equal(fallbackRes.json.generatedByModel, false);
    const inLbs = await offlineServer.call("POST", "/v1/nutrition/checkin/narrate", { body: { summary, unit: "lbs" } });
    assert.match(inLbs.json.narrative, /168\.4 lbs/);
    await offlineServer.close();
  });

  test("product swaps come from the model, minus any the person can't have, and fall back offline", async () => {
    const product = {
      name: "Cream biscuit",
      per100g: { kcal: 490, protein: 5.5, carbs: 70, fat: 21, sugar: 34, saturatedFat: 10, sodiumMg: 300 },
      ingredientsText: "Maida, sugar, palm oil, milk solids",
    };
    const profile = { goal: "lose" as const, diet: "vegan" as const, allergies: ["nuts"] };
    const ai = fakeAi([
      {
        swaps: [
          { name: "Roasted chana", why: "Protein and fibre, little sugar." },
          { name: "Peanut chikki", why: "Has nuts, which they avoid." },
          { name: "Plain curd with fruit", why: "Curd is not vegan." },
          { name: "Fresh fruit", why: "Sweet with fibre." },
        ],
      },
    ]);
    const server = await makeServer(ai);
    const res = await server.call("POST", "/v1/products/swaps", { body: { product, profile } });
    assert.equal(res.status, 200);
    assert.equal(res.json.generatedByModel, true);
    assert.deepEqual(
      (res.json.swaps as { name: string }[]).map((s) => s.name),
      ["Roasted chana", "Fresh fruit"]
    );
    assert.match(ai.prompts[0] ?? "", /High in sugar: 34 g per 100 g/);
    assert.match(ai.prompts[0] ?? "", /STRICTLY vegan/);
    const cachedRes = await server.call("POST", "/v1/products/swaps", { body: { product, profile } });
    assert.equal(cachedRes.status, 200);
    assert.equal(cachedRes.json.generatedByModel, true);
    assert.deepEqual(cachedRes.json.swaps, res.json.swaps);
    assert.equal(ai.prompts.length, 1, "repeat swap request should hit cache without calling the model");
    await server.close();

    const offline = await makeServer(fakeAi());
    const fallback = await offline.call("POST", "/v1/products/swaps", { body: { product, profile } });
    assert.equal(fallback.status, 200);
    assert.equal(fallback.json.generatedByModel, false);
    assert.ok(fallback.json.swaps.length > 0);
    assert.ok((fallback.json.swaps as { name: string }[]).every((s) => !/curd|nuts|chaas/i.test(s.name)));

    const bad = await offline.call("POST", "/v1/products/swaps", { body: { product: { ...product, per100g: { kcal: -1 } }, profile } });
    assert.equal(bad.status, 400);
    await offline.close();
  });

  test("a good product gets no swaps and no model call", async () => {
    const ai = fakeAi([{ swaps: [{ name: "x", why: "y" }] }]);
    const server = await makeServer(ai);
    const res = await server.call("POST", "/v1/products/swaps", {
      body: { product: { name: "Roasted chana", per100g: { kcal: 370, protein: 22, carbs: 58, fat: 5, sugar: 2, fiber: 17 } }, profile: {} },
    });
    assert.equal(res.status, 200);
    assert.deepEqual(res.json.swaps, []);
    assert.equal(ai.prompts.length, 0);
    await server.close();
  });

  test("coach answers everyone from the context the app sends, and keeps it in the prompt", async () => {
    const prompts: string[] = [];
    const systemInstructions: string[] = [];
    const server = await makeServer({
      json: (prompt: string, options) => {
        prompts.push(prompt);
        systemInstructions.push(options?.systemInstruction ?? "");
        return Promise.resolve({ answer: "Have the dahi bowl at 4 PM: it closes most of your 40 g protein gap." });
      },
    });
    const body = {
      question: "How do I hit protein today?",
      history: [{ role: "user", text: "hi" }, { role: "coach", text: "Hi, ask me anything." }],
      persona: {
        name: "Arjun",
        title: "Strength Guru",
        gender: "male",
        role: "strength",
        region: "south_asian",
        tone: "direct",
        specialty: "Vegetarian · South Indian kitchen · Strength training",
      },
      context: {
        now: { time: "15:30", weekday: "Sunday" },
        profile: {
          sex: "male",
          age: 29,
          goal: "lose",
          diet: "vegetarian",
          allergies: ["peanut"],
          motivations: ["family", "strength"],
          mealCooks: { lunch: "tiffin" },
          nudgeTone: "direct",
        },
        targets: { kcal: 1800, proteinG: 100, carbsG: 200, fatG: 55 },
        today: { eaten: { kcal: 900, proteinG: 60, carbsG: 100, fatG: 30 }, logged: ["Besan chilla"] },
        plan: [{ slot: "Snack", name: "Dahi with Papaya", kcal: 203, proteinG: 10, status: "ahead" }],
      },
    };
    const res = await server.call("POST", "/v1/coach/ask", { body });
    assert.equal(res.status, 200);
    assert.match(res.json.answer, /dahi/);
    assert.equal(prompts.length, 1);
    assert.match(prompts[0], /Arjun/);
    assert.match(prompts[0], /peanut/);
    assert.match(prompts[0], /How do I hit protein today\?/);
    assert.match(prompts[0], /Answering style \(Direct\)/);
    assert.match(prompts[0], /south_asian/);
    assert.match(prompts[0], /lunch=tiffin/);
    assert.match(systemInstructions[0], /skin or hair health/i);
    assert.match(systemInstructions[0], /politics, public figures/i);

    const bad = await server.call("POST", "/v1/coach/ask", {
      body: { ...body, question: "" },
    });
    assert.equal(bad.status, 400);
    await server.close();
  });

  test("coach says the model is unavailable instead of inventing an answer", async () => {
    const server = await makeServer({ json: () => Promise.resolve({}) });
    const res = await server.call("POST", "/v1/coach/ask", {
      body: {
        question: "Can I eat a samosa?",
        persona: { name: "Maya", title: "Lean Coach" },
        context: { now: { time: "18:00", weekday: "Monday" }, profile: { sex: "female" }, today: { logged: [] } },
      },
    });
    assert.equal(res.status, 503);
    await server.close();
  });

  test("constraint parser uses model when available and falls back deterministically", async () => {
    let aiCalls = 0;
    const server = await makeServer({
      json: () => {
        aiCalls++;
        return Promise.resolve({
          avoidFoods: ["onion", "garlic"],
          meatFreeWeekdays: [2],
          kitchenAppliances: ["kettle"],
          summary: "Avoid onion/garlic, meat-free Tuesdays, kettle-only recipes.",
        });
      },
    });
    // Deterministic-first handles unambiguous dietary/appliance notes at $0;
    // ambiguous notes escalate to the model and fall back cleanly offline.
    const cleanNote = "no onion/garlic, only have a kettle";
    const cleanRes = await server.call("POST", "/v1/plans/constraints/parse", {
      body: { note: cleanNote, isIndianRegion: true },
    });
    assert.equal(cleanRes.status, 200);
    assert.equal(cleanRes.json.generatedByModel, false);
    assert.equal(aiCalls, 0);
    assert.ok(cleanRes.json.avoidFoods.includes("onion"));
    assert.deepEqual(cleanRes.json.kitchenAppliances, ["kettle"]);

    const ambiguousNote = "fasting every Ekadashi and avoid nightshades";
    const res = await server.call("POST", "/v1/plans/constraints/parse", {
      body: { note: ambiguousNote, isIndianRegion: true },
    });
    assert.equal(res.status, 200);
    assert.equal(res.json.generatedByModel, true);
    assert.equal(aiCalls, 1);
    assert.ok(res.json.avoidFoods.includes("onion"));
    await server.close();

    const offlineServer = await makeServer(fakeAi());
    const fallbackRes = await offlineServer.call("POST", "/v1/plans/constraints/parse", {
      body: { note: cleanNote, isIndianRegion: true },
    });
    assert.equal(fallbackRes.status, 200);
    assert.equal(fallbackRes.json.generatedByModel, false);
    assert.deepEqual(fallbackRes.json.kitchenAppliances, ["kettle"]);
    await offlineServer.close();
  });

  test("craving generator, URL importer & community_verified promotion work without account", async () => {
    let aiCalls = 0;
    const server = await makeServer({
      json: () => {
        aiCalls++;
        return Promise.resolve({
          name: "Crispy Spicy Tofu Stir Fry",
          prepMinutes: 10,
          cookMinutes: 12,
          ingredients: [
            { name: "tofu", quantity: 150, unit: "g", gramsEstimate: 150, scalingType: "linear", allergens: ["soy"] },
            { name: "cooking oil", quantity: 1, unit: "tsp", gramsEstimate: 5, scalingType: "sublinear", allergens: [] },
          ],
          steps: ["Sear pressed tofu.", "Toss with chilli flakes."],
          tips: ["Serve hot."],
        });
      },
    });

    const cravingRes = await server.call("POST", "/v1/recipes/craving", {
      body: { prompt: "crispy spicy tofu under ₹100", targetCalories: 400, dietaryPreference: "vegan" },
    });
    assert.equal(cravingRes.status, 200);
    assert.equal(cravingRes.json.generatedByModel, true);
    assert.equal(aiCalls, 1);
    assert.equal(cravingRes.json.recipe.source, "craving_generated");

    const offlineServer = await makeServer(fakeAi());
    const importRes = await offlineServer.call("POST", "/v1/recipes/import-url", {
      body: { rawText: "High Protein Besan Chilla\n80 g besan\n50 g paneer\n1 tsp ghee", targetCalories: 380 },
    });
    assert.equal(importRes.status, 200);
    const id = importRes.json.recipe.id as string;
    await offlineServer.call("POST", "/v1/recipes/rate", { body: { recipeId: id, rating: 4 } });
    await offlineServer.call("POST", "/v1/recipes/rate", { body: { recipeId: id, rating: 5 } });
    const thirdRate = await offlineServer.call("POST", "/v1/recipes/rate", {
      body: { recipeId: id, rating: 4 },
    });
    assert.equal(thirdRate.status, 200);
    assert.equal(thirdRate.json.source, "community_verified");
    await server.close();
    await offlineServer.close();
  });

  test("Tier-3 text decomposition works and caches globally for $0 repeat lookups", async () => {
    let aiCalls = 0;
    const server = await makeServer({
      json: () => {
        aiCalls++;
        return Promise.resolve({
          mealName: "Special Hosteller Combo",
          items: [
            { name: "paneer", grams: 100 },
            { name: "roti", grams: 70 },
          ],
        });
      },
    });

    const first = await server.call("POST", "/v1/analyze/text", {
      body: { description: "1 plate secret mystery hosteller combo" },
    });
    assert.equal(first.status, 200);
    assert.equal(aiCalls, 1);
    assert.ok(first.json.items.length >= 2);
    assert.deepEqual(first.json.unmatched, []);
    assert.equal(first.json.resolutionTier, 3);
    assert.equal(typeof first.json.gutHealth?.prebioticScore, "number");
    assert.equal(typeof first.json.gutHealth?.probioticCfuTier, "number");

    const repeatRes = await server.call("POST", "/v1/analyze/text", {
      body: { description: "1 plate secret mystery hosteller combo" },
    });
    assert.equal(repeatRes.status, 200);
    assert.equal(aiCalls, 1);
    assert.ok(repeatRes.json.items.length >= 2);
    assert.equal(repeatRes.json.resolutionTier, 3);
    await server.close();
  });

  test("/v1/plans/workout/constraints/parse runs deterministic-first and escalates ambiguous notes to model", async () => {
    let aiCalls = 0;
    const server = await makeServer({
      json: () => {
        aiCalls += 1;
        return Promise.resolve({
          injuries: ["knee_pain"],
          sessionMinutes: 35,
          swapExercise: "Barbell Back Squat",
          formCues: ["Brace core before descending", "Push knees slightly out"],
          summary: "Adjusted for knee sensitivity and a 35-minute session.",
        });
      },
    });

    const deterministicRes = await server.call("POST", "/v1/plans/workout/constraints/parse", {
      body: {
        note: "My knee hurts, keep it to 35 mins and swap squat",
        currentExercise: "Barbell Back Squat",
      },
    });
    assert.equal(deterministicRes.status, 200);
    assert.equal(aiCalls, 0);
    assert.equal(deterministicRes.json.generatedByModel, false);
    assert.deepEqual(deterministicRes.json.injuries, ["knee_pain"]);
    assert.equal(deterministicRes.json.sessionMinutes, 35);

    const ambiguousRes = await server.call("POST", "/v1/plans/workout/constraints/parse", {
      body: {
        note: "Feeling fatigued after travel, keep things gentle today",
      },
    });
    assert.equal(ambiguousRes.status, 200);
    assert.equal(aiCalls, 1);
    assert.equal(ambiguousRes.json.generatedByModel, true);
    assert.ok(ambiguousRes.json.formCues.includes("Brace core before descending"));

    // Repeat ambiguous note hits server cache with zero additional model calls.
    const cachedRes = await server.call("POST", "/v1/plans/workout/constraints/parse", {
      body: {
        note: "  feeling   fatigued after travel, keep things gentle today ",
      },
    });
    assert.equal(cachedRes.status, 200);
    assert.equal(aiCalls, 1);
    assert.deepEqual(cachedRes.json, ambiguousRes.json);
    await server.close();

    const offlineServer = await makeServer(fakeAi());
    const fallbackRes = await offlineServer.call("POST", "/v1/plans/workout/constraints/parse", {
      body: {
        note: "My knee hurts, keep it to 35 mins and swap squat",
        currentExercise: "Barbell Back Squat",
      },
    });
    assert.equal(fallbackRes.status, 200);
    assert.equal(fallbackRes.json.generatedByModel, false);
    assert.ok(fallbackRes.json.injuries.includes("knee_pain"));
    assert.equal(fallbackRes.json.sessionMinutes, 35);
    assert.equal(fallbackRes.json.swapExercise, "Wall Sit");
    assert.ok(fallbackRes.json.formCues.length > 0);
    await offlineServer.close();
  });
});

describe("client IP for rate limits", () => {
  const request = (server: Awaited<ReturnType<typeof makeServer>>, i: number, headers: Record<string, string>) =>
    server.call("POST", "/v1/foods/requests", { body: { name: `food ${i}` }, headers });

  test("by default, spoofed X-Forwarded-For / CF-Connecting-IP don't buy a fresh bucket", async () => {
    const server = await makeServer();
    const statuses: number[] = [];
    for (let i = 0; i < 31; i++) {
      const res = await request(server, i, { "x-forwarded-for": `1.1.1.${i}`, "cf-connecting-ip": `2.2.2.${i}` });
      statuses.push(res.status);
    }
    assert.deepEqual(statuses.slice(0, 30), Array<number>(30).fill(204));
    assert.equal(statuses[30], 429);
    await server.close();
  });

  test("behind one trusted proxy, the address it appends is the client", async () => {
    const server = await makeServer(fakeAi(), { trustedProxy: 1 });
    // The same real client (198.51.100.7) sending a new fake left part each time stays one bucket.
    for (let i = 0; i < 30; i++) {
      const res = await request(server, i, { "x-forwarded-for": `9.9.9.${i}, 198.51.100.7` });
      assert.equal(res.status, 204);
    }
    assert.equal((await request(server, 30, { "x-forwarded-for": "9.9.9.200, 198.51.100.7" })).status, 429);
    // A different real client has its own bucket.
    assert.equal((await request(server, 31, { "x-forwarded-for": "198.51.100.8" })).status, 204);
    await server.close();
  });
});

describe("recipe rating rate limit", () => {
  test("20 ratings a day per address; the 21st is rate_limited", async () => {
    const server = await makeServer();
    const res = await server.call("POST", "/v1/recipes/rate", { body: { recipeId: "r1", rating: 5 } });
    assert.equal(res.status, 200);
    for (let i = 1; i < 20; i++) {
      const r = await server.call("POST", "/v1/recipes/rate", { body: { recipeId: "r1", rating: 5 } });
      assert.equal(r.status, 200, `rating ${i + 1} should go through`);
    }
    const over = await server.call("POST", "/v1/recipes/rate", { body: { recipeId: "r2", rating: 5 } });
    assert.equal(over.status, 429);
    assert.equal(over.json.error.code, "rate_limited");
    await server.close();
  });
});

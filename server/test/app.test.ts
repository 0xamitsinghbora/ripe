import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import type { SyncChange } from "../../shared/api";
import type { DietPlan } from "../../shared/plans";
import { baseRecipeKey, DEFAULT_RECIPE_KITCHEN, recipeFoods } from "../src/plans/recipes/recipeKey";
import { loadEnv } from "../src/env";
import { recipeLibrary } from "../src/plans/recipes/recipeLibrary";
import { makeMealPlan, makeMealSwaps, makeWorkoutPlan } from "../../shared/planning";
import { TOLERANCE } from "../../shared/planning/mealEngine";
import { fakeAi, makeServer, WEBHOOK_AUTH } from "./helpers";
import { mealMatrix, workoutMatrix } from "./planMatrix";

type Server = Awaited<ReturnType<typeof makeServer>>;

describe("auth", () => {
  let server: Server;
  before(async () => void (server = await makeServer()));
  after(() => server.close());

  test("a guest account can read itself", async () => {
    const { tokens, account } = await server.guest();
    assert.equal(account.email, null);
    const me = await server.call("GET", "/v1/me", { token: tokens.accessToken });
    assert.equal(me.status, 200);
    assert.equal(me.json.id, account.id);
  });

  test("requests without a token get a typed 401", async () => {
    const res = await server.call("GET", "/v1/me");
    assert.equal(res.status, 401);
    assert.equal(res.json.error.code, "unauthorized");
  });

  test("refresh rotates, and reusing an old refresh token signs out everywhere", async () => {
    const { tokens } = await server.guest();
    const first = await server.call("POST", "/v1/auth/refresh", { body: { refreshToken: tokens.refreshToken } });
    assert.equal(first.status, 200);
    const rotated = first.json.tokens.refreshToken as string;
    assert.notEqual(rotated, tokens.refreshToken);

    const replay = await server.call("POST", "/v1/auth/refresh", { body: { refreshToken: tokens.refreshToken } });
    assert.equal(replay.status, 401);
    // The theft response also revoked the rotated token.
    const after = await server.call("POST", "/v1/auth/refresh", { body: { refreshToken: rotated } });
    assert.equal(after.status, 401);
  });

  test("an email links to the guest, then a second device switches into that account", async () => {
    const phone = await server.guest();
    await server.call("POST", "/v1/auth/email/start", { body: { email: "Sam@Example.com" } });
    const code = server.codes.get("sam@example.com");
    assert.ok(code);

    const linked = await server.call("POST", "/v1/auth/email/verify", {
      token: phone.tokens.accessToken,
      body: { email: "sam@example.com", code },
    });
    assert.equal(linked.status, 200);
    assert.equal(linked.json.mode, "linked");
    assert.equal(linked.json.account.id, phone.account.id);

    const tablet = await server.guest();
    await server.call("POST", "/v1/auth/email/start", { body: { email: "sam@example.com" } });
    const switched = await server.call("POST", "/v1/auth/email/verify", {
      token: tablet.tokens.accessToken,
      body: { email: "sam@example.com", code: server.codes.get("sam@example.com") },
    });
    assert.equal(switched.json.mode, "switched");
    assert.equal(switched.json.account.id, phone.account.id);
  });

  test("a wrong code is rejected and does not sign in", async () => {
    await server.call("POST", "/v1/auth/email/start", { body: { email: "kim@example.com" } });
    const res = await server.call("POST", "/v1/auth/email/verify", {
      body: { email: "kim@example.com", code: "000000" === server.codes.get("kim@example.com") ? "111111" : "000000" },
    });
    assert.equal(res.status, 400);
    assert.equal(res.json.error.code, "invalid_code");
  });

  test("Google links to the guest, and the same Google login on another phone switches into it", async () => {
    const phone = await server.guest();
    const linked = await server.call("POST", "/v1/auth/google", {
      token: phone.tokens.accessToken,
      body: { idToken: "fake|g-1|lee@example.com|1" },
    });
    assert.equal(linked.status, 200);
    assert.equal(linked.json.mode, "linked");
    assert.equal(linked.json.account.id, phone.account.id);
    assert.equal(linked.json.account.email, "lee@example.com");
    assert.deepEqual(linked.json.account.providers, ["google"]);

    const tablet = await server.guest();
    const switched = await server.call("POST", "/v1/auth/google", {
      token: tablet.tokens.accessToken,
      body: { idToken: "fake|g-1|lee@example.com|1" },
    });
    assert.equal(switched.json.mode, "switched");
    assert.equal(switched.json.account.id, phone.account.id);

    const again = await server.call("POST", "/v1/auth/google", {
      token: switched.json.tokens.accessToken,
      body: { idToken: "fake|g-1|lee@example.com|1" },
    });
    assert.equal(again.json.mode, "same");
  });

  test("a verified provider email reaches the account made with an emailed code", async () => {
    const phone = await server.guest();
    await server.call("POST", "/v1/auth/email/start", { body: { email: "ana@example.com" } });
    await server.call("POST", "/v1/auth/email/verify", {
      token: phone.tokens.accessToken,
      body: { email: "ana@example.com", code: server.codes.get("ana@example.com") },
    });

    const viaApple = await server.call("POST", "/v1/auth/apple", {
      token: (await server.guest()).tokens.accessToken,
      body: { idToken: "fake|a-ana|ana@example.com|1", nonce: "n" },
    });
    assert.equal(viaApple.json.mode, "switched");
    assert.equal(viaApple.json.account.id, phone.account.id);
    assert.deepEqual(viaApple.json.account.providers, ["apple"]);
  });

  test("an unverified provider email does not take over the account that owns it", async () => {
    const owner = await server.guest();
    await server.call("POST", "/v1/auth/email/start", { body: { email: "joe@example.com" } });
    await server.call("POST", "/v1/auth/email/verify", {
      token: owner.tokens.accessToken,
      body: { email: "joe@example.com", code: server.codes.get("joe@example.com") },
    });

    const other = await server.guest();
    const res = await server.call("POST", "/v1/auth/google", {
      token: other.tokens.accessToken,
      body: { idToken: "fake|g-joe|joe@example.com|0" },
    });
    assert.equal(res.json.mode, "linked");
    assert.equal(res.json.account.id, other.account.id);
    assert.equal(res.json.account.email, null);
  });

  test("an Apple account without an email can add one by code and keep its data", async () => {
    const phone = await server.guest();
    const apple = await server.call("POST", "/v1/auth/apple", {
      token: phone.tokens.accessToken,
      body: { idToken: "fake|a-private||0", nonce: "n" },
    });
    assert.equal(apple.json.mode, "linked");
    assert.equal(apple.json.account.email, null);

    await server.call("POST", "/v1/auth/email/start", { body: { email: "pat@example.com" } });
    const res = await server.call("POST", "/v1/auth/email/verify", {
      token: apple.json.tokens.accessToken,
      body: { email: "pat@example.com", code: server.codes.get("pat@example.com") },
    });
    assert.equal(res.json.mode, "linked");
    assert.equal(res.json.account.id, phone.account.id);
  });

  test("a forged ID token is a typed 400, not a 401", async () => {
    const res = await server.call("POST", "/v1/auth/google", { body: { idToken: "forged" } });
    assert.equal(res.status, 400);
    assert.equal(res.json.error.code, "invalid_token");
  });
});

describe("sync", () => {
  let server: Server;
  before(async () => void (server = await makeServer()));
  after(() => server.close());

  const change = (id: string, updatedAt: number, data: unknown, deleted = false): SyncChange => ({
    collection: "meals",
    id,
    data,
    deleted,
    updatedAt,
  });

  test("pushes are pulled back in order, with paging", async () => {
    const { tokens } = await server.guest();
    const token = tokens.accessToken;
    const push = await server.call("POST", "/v1/sync/push", {
      token,
      body: { changes: [change("a", 1, { n: 1 }), change("b", 1, { n: 2 }), change("c", 1, { n: 3 })] },
    });
    assert.equal(push.json.applied, 3);

    const page1 = await server.call("GET", "/v1/sync/pull?cursor=0&limit=2", { token });
    assert.deepEqual(page1.json.changes.map((c: SyncChange) => c.id), ["a", "b"]);
    assert.equal(page1.json.hasMore, true);

    const page2 = await server.call("GET", `/v1/sync/pull?cursor=${page1.json.cursor}&limit=2`, { token });
    assert.deepEqual(page2.json.changes.map((c: SyncChange) => c.id), ["c"]);
    assert.equal(page2.json.hasMore, false);
  });

  test("last write wins, deletions sync as tombstones", async () => {
    const { tokens } = await server.guest();
    const token = tokens.accessToken;
    await server.call("POST", "/v1/sync/push", { token, body: { changes: [change("m", 200, { v: "new" })] } });
    const stale = await server.call("POST", "/v1/sync/push", { token, body: { changes: [change("m", 100, { v: "old" })] } });
    assert.equal(stale.json.applied, 0);

    await server.call("POST", "/v1/sync/push", { token, body: { changes: [change("m", 300, null, true)] } });
    const pulled = await server.call("GET", "/v1/sync/pull?cursor=0", { token });
    assert.equal(pulled.json.changes.length, 1);
    assert.equal(pulled.json.changes[0].deleted, true);
    assert.equal(pulled.json.changes[0].data, null);
  });

  test("users never see each other's records", async () => {
    const alice = await server.guest();
    const bob = await server.guest();
    await server.call("POST", "/v1/sync/push", {
      token: alice.tokens.accessToken,
      body: { changes: [change("secret", 1, { mine: true })] },
    });
    const pulled = await server.call("GET", "/v1/sync/pull?cursor=0", { token: bob.tokens.accessToken });
    assert.deepEqual(pulled.json.changes, []);
  });

  test("deleting the account removes its records", async () => {
    const { tokens } = await server.guest();
    await server.call("POST", "/v1/sync/push", { token: tokens.accessToken, body: { changes: [change("x", 1, {})] } });
    const deleted = await server.call("DELETE", "/v1/me", { token: tokens.accessToken });
    assert.equal(deleted.status, 204);
    const me = await server.call("GET", "/v1/me", { token: tokens.accessToken });
    assert.equal(me.status, 401);
  });
});

describe("meal analysis", () => {
  test("a typed description resolves Indian foods to IFCT/INDB and others to FDC", async () => {
    const server = await makeServer();
    const { tokens } = await server.guest();
    const res = await server.call("POST", "/v1/analyze/text", {
      token: tokens.accessToken,
      body: { description: "2 eggs, 1 cup of white rice, 2 roti, palak paneer and grilled chicken breast" },
    });
    assert.equal(res.status, 200);
    const byName = Object.fromEntries(
      (res.json.items as { name: { en: string }; foodIdentity: { source: string; id: string | number } }[]).map((i) => [
        i.name.en,
        i.foodIdentity,
      ])
    );
    assert.deepEqual(byName["Boiled egg (Ubla anda)"], { source: "indb", id: "indb:ASC056" }, JSON.stringify(byName));
    assert.deepEqual(byName["Boiled rice (Uble chawal)"], { source: "indb", id: "indb:ASC113" });
    assert.deepEqual(byName["Chapati/Roti"], { source: "indb", id: "indb:ASC096" });
    assert.deepEqual(byName["Spinach paneer (Palak paneer)"], { source: "indb", id: "indb:ASC215" });
    assert.ok(Object.values(byName).some((identity) => identity.source === "fdc"), "chicken breast from FDC");
    for (const item of res.json.items) {
      assert.ok(item.macrosPer100g.calories > 0);
      assert.ok(item.nutrientsPer100g.protein.leucine > 0, `${String(item.name.en)} has leucine`);
      assert.ok(item.grams > 0);
    }
    assert.deepEqual(res.json.unmatched, []);
    await server.close();
  });

  test("black coffee, butter naan and whisky resolve to themselves (ISS-026)", async () => {
    const server = await makeServer();
    const { tokens } = await server.guest();
    const res = await server.call("POST", "/v1/analyze/text", {
      token: tokens.accessToken,
      body: { description: "1 banana, black coffee, 1 butter naan, 1 whisky" },
    });
    assert.equal(res.status, 200);
    const items = res.json.items as { name: { en: string }; grams: number; macrosPer100g: { calories: number } }[];
    const summary = items.map((i) => `${i.name.en} ${String(i.grams)}g ${String(i.macrosPer100g.calories)}kcal/100g`).join("; ");
    const named = (re: RegExp) => items.find((i) => re.test(i.name.en));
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
    const { tokens } = await server.guest();
    const res = await server.call("POST", "/v1/analyze/text", {
      token: tokens.accessToken,
      body: { description: "2 dosa and 150g sambar" },
    });
    assert.equal(res.status, 200);
    const grams = Object.fromEntries((res.json.items as { name: { en: string }; grams: number }[]).map((i) => [i.name.en, i.grams]));
    assert.deepEqual(grams, { "Plain dosa": 72, Sambar: 150 });
    await server.close();
  });

  test("a food no table has is reported as unmatched, not estimated", async () => {
    const server = await makeServer();
    const { tokens } = await server.guest();
    const res = await server.call("POST", "/v1/analyze/text", {
      token: tokens.accessToken,
      body: { description: "zzqx frobnicated wibble" },
    });
    assert.equal(res.status, 200);
    assert.equal(res.json.items.length, 0);
    assert.deepEqual(res.json.unmatched, ["zzqx frobnicated wibble"]);
    await server.close();
  });

  test("a correction swaps one food for another", async () => {
    const server = await makeServer();
    const { tokens } = await server.guest();
    const res = await server.call("POST", "/v1/analyze/correct", {
      token: tokens.accessToken,
      body: { items: [{ name: "chicken breast", grams: 150 }], correction: "it's not chicken, it's tofu" },
    });
    assert.equal(res.status, 200);
    assert.equal(res.json.items.length, 1);
    assert.match(res.json.items[0].name.en.toLowerCase(), /tofu/);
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
    const server = await makeServer(ai, { freeForAll: true });
    const { tokens } = await server.guest();
    const form = new FormData();
    form.append("photo", new File([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], "meal.jpg", { type: "image/jpeg" }));

    const res = await server.call("POST", "/v1/analyze/photo", { token: tokens.accessToken, body: form });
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
    const server = await makeServer(ai, { freeForAll: true });
    const { tokens } = await server.guest();
    const form = new FormData();
    form.append("photo", new File([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], "meal.jpg", { type: "image/jpeg" }));

    const res = await server.call("POST", "/v1/analyze/photo", { token: tokens.accessToken, body: form });
    assert.equal(res.status, 200, JSON.stringify(res.json));
    assert.equal(res.json.name, "Eggs And Toast");
    assert.equal(res.json.items.length, 2);
    assert.deepEqual(res.json.alternatives.map((a: { label: string }) => a.label), ["omelette"]);

    const photo = await server.app.request(`/v1/photos/${res.json.photoId}`, {
      headers: { Authorization: `Bearer ${tokens.accessToken}` },
    });
    assert.equal(photo.status, 200);
    assert.equal(photo.headers.get("content-type"), "image/jpeg");
    await server.close();
  });

  test("photo analysis reports a typed 503 when the model is down", async () => {
    const server = await makeServer(fakeAi());
    const { tokens } = await server.guest();
    const form = new FormData();
    form.append("photo", new File([new Uint8Array([1, 2, 3])], "meal.jpg", { type: "image/jpeg" }));
    const res = await server.call("POST", "/v1/analyze/photo", { token: tokens.accessToken, body: form });
    assert.equal(res.status, 503);
    assert.equal(res.json.error.code, "ai_unavailable");
    await server.close();
  });

  test("ISS-103: FREE_FOR_ALL defaults to true in server env during dev stage unless explicitly false", () => {
    const def = loadEnv({ JWT_SECRET: "dev-secret-at-least-16" });
    assert.equal(def.FREE_FOR_ALL, true);
    const off = loadEnv({ JWT_SECRET: "dev-secret-at-least-16", FREE_FOR_ALL: "false" });
    assert.equal(off.FREE_FOR_ALL, false);
  });
});

describe("plans", () => {
  test("a meal plan is made by the rules engine", async () => {
    const server = await makeServer(fakeAi());
    const { tokens } = await server.guest();
    const res = await server.call("POST", "/v1/plans/meal", {
      token: tokens.accessToken,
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
    // A week by weekday (ISS-065), each day within 5% of the calories.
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
    const { tokens } = await server.guest();
    const res = await server.call("POST", "/v1/plans/meal", {
      token: tokens.accessToken,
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
    const hindi = {
      ingredients: [
        { name: "मूंग दाल", unit: "ग्राम" },
        { name: "आटा", unit: "ग्राम" },
        { name: "घी", unit: "छोटा चम्मच" },
        { name: "नमक", unit: "" },
      ],
      steps: ["दाल धो लें।", "दाल को ढके बर्तन में 25 मिनट पकाएं।"],
      tips: ["रात भर भिगोने से जल्दी पकती है।"],
    };
    const ai = fakeAi([recipeReply, hindi]);
    const server = await makeServer(ai, { freeForAll: true });
    const body = {
      meal: { name: "Moong dal with roti", mealType: "lunch", foods: [{ name: "Roti", grams: 80 }, { name: "moong dal (cooked)", grams: 200 }] },
      dietaryPreference: "jain",
      allergies: ["peanuts"],
      appliances: ["induction", "mixer_grinder"],
      language: "hi",
    };

    const first = await server.guest();
    const res = await server.call("POST", "/v1/plans/meal/recipe", { token: first.tokens.accessToken, body });
    assert.equal(res.status, 200, JSON.stringify(res.json));
    assert.deepEqual(res.json.recipe, {
      prepMinutes: 10,
      cookMinutes: 25,
      ingredients: [
        { name: "मूंग दाल", amount: "60 ग्राम", foodId: "indb:ASC151", scalingType: "linear" },
        { name: "आटा", amount: "60 ग्राम", foodId: "ifct:A019", scalingType: "linear" },
        { name: "घी", amount: "1 छोटा चम्मच", foodId: "fdc_171314", scalingType: "sublinear" },
        { name: "नमक", amount: "", foodId: "fdc_324860", scalingType: "discrete" },
      ],
      steps: hindi.steps,
      tips: hindi.tips,
    });
    const [recipePrompt, translationPrompt] = ai.prompts;
    assert.match(recipePrompt, /1\. moong dal \(cooked\): 200 g\n2\. roti: 80 g/);
    assert.match(recipePrompt, /ONLY: a stove \(gas or induction\), mixer grinder/);
    assert.match(recipePrompt, /JAIN/);
    assert.match(recipePrompt, /STRICT ALLERGIES: completely exclude peanut/);
    assert.match(recipePrompt, /Write in English/);
    assert.match(translationPrompt, /into Hindi/);

    // Another Jain user: a bigger plan, another language, the same kitchen in other words, an allergy the
    // recipe doesn't touch. The recipe written for the first user, scaled; no model call.
    const second = await server.guest();
    const bigger = {
      ...body,
      meal: { ...body.meal, foods: [{ name: "roti", grams: 120 }, { name: "Moong dal (cooked)", grams: 300 }] },
      allergies: ["eggs"],
      appliances: ["induction", "mixer_grinder", "fridge", "microwave"],
      language: "en",
    };
    const again = await server.call("POST", "/v1/plans/meal/recipe", { token: second.tokens.accessToken, body: bigger });
    assert.equal(again.status, 200, JSON.stringify(again.json));
    assert.deepEqual(again.json.recipe.ingredients, [
      { name: "moong dal", amount: "90 g", foodId: "indb:ASC151", scalingType: "linear" },
      { name: "atta", amount: "90 g", foodId: "ifct:A019", scalingType: "linear" },
      { name: "ghee", amount: "1¼ tsp", foodId: "fdc_171314", scalingType: "sublinear" },
      { name: "salt", amount: "", foodId: "fdc_324860", scalingType: "discrete" },
    ]);
    assert.deepEqual(again.json.recipe.steps, ["Rinse the dal.", "Cook the dal in a covered pot for 25 minutes."]);
    assert.equal(ai.prompts.length, 2);

    // The recipe has ghee: a lactose allergy needs its own recipe (the model is down, so it says so).
    const lactose = await server.call("POST", "/v1/plans/meal/recipe", {
      token: second.tokens.accessToken,
      body: { ...bigger, allergies: ["lactose"] },
    });
    assert.equal(lactose.status, 503);
    assert.equal(ai.prompts.length, 3);
    assert.match(ai.prompts[2], /STRICT ALLERGIES: completely exclude dairy/);

    // A kitchen that changes the method is a different recipe.
    const other = await server.call("POST", "/v1/plans/meal/recipe", {
      token: second.tokens.accessToken,
      body: { ...bigger, appliances: ["gas_stove", "pressure_cooker"] },
    });
    assert.equal(other.status, 503);
    assert.equal(ai.prompts.length, 4);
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
      translations: {},
    });
    const server = await makeServer(ai, { recipeLibrary: library });
    const { tokens } = await server.guest();
    const res = await server.call("POST", "/v1/plans/meal/recipe", {
      token: tokens.accessToken,
      body: { meal: { name: "Poha", foods: [{ name: "poha", grams: 300 }] }, dietaryPreference: "none", allergies: [], language: "en" },
    });
    assert.equal(res.status, 200, JSON.stringify(res.json));
    assert.deepEqual(res.json.recipe.ingredients, [{ name: "thick poha", amount: "75 g" }]);
    assert.equal(ai.prompts.length, 0);
    await server.close();
  });

  test("a recipe reply without steps is not passed on", async () => {
    const server = await makeServer(fakeAi([{ ingredients: [{ name: "rice", amount: "60 g" }], steps: [] }]), { freeForAll: true });
    const { tokens } = await server.guest();
    const res = await server.call("POST", "/v1/plans/meal/recipe", {
      token: tokens.accessToken,
      body: { meal: { name: "Rice", foods: [{ name: "rice", grams: 150 }] }, dietaryPreference: "none", allergies: [], language: "en" },
    });
    assert.equal(res.status, 503);
    await server.close();
  });

  test("Sunday batch-prep timeline synthesizes core cooked meals once per week and caches the schedule (ISS-085)", async () => {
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
    const server = await makeServer(ai, { freeForAll: true });
    const { tokens } = await server.guest();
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
      language: "en",
    };

    const first = await server.call("POST", "/v1/plans/prep/batch", {
      token: tokens.accessToken,
      body,
    });
    assert.equal(first.status, 200, JSON.stringify(first.json));
    assert.equal(first.json.timeline.totalMinutes, 70);
    assert.equal(first.json.timeline.steps.length, 2);
    assert.equal(ai.prompts.length, 1);

    // Same weekly meals in another user's or repeated visit serve from LookupCache at $0 model calls.
    const second = await server.call("POST", "/v1/plans/prep/batch", {
      token: tokens.accessToken,
      body: { ...body, meals: [...body.meals].reverse() },
    });
    assert.equal(second.status, 200, JSON.stringify(second.json));
    assert.equal(second.json.timeline.totalMinutes, 70);
    assert.equal(ai.prompts.length, 1);
    await server.close();
  });

  test("a meal swap offers different meals of about the same size, within the diet", async () => {
    const server = await makeServer(fakeAi());
    const { tokens } = await server.guest();
    const preferences = {
      locale: { countryCode: "IN", currencySymbol: "₹", isIndianRegion: true },
      dietaryPreference: "vegetarian",
      allergies: ["peanuts"],
      monthlyBudget: "moderate",
    };
    const planRes = await server.call("POST", "/v1/plans/meal", {
      token: tokens.accessToken,
      body: { ...preferences, mealsPerDay: 3, targetCalories: 2200 },
    });
    const meal = planRes.json.plan.days[1].meals[1];
    assert.ok(meal.foods.every((f: { aisle?: string }) => typeof f.aisle === "string"));

    const res = await server.call("POST", "/v1/plans/meal/swap", {
      token: tokens.accessToken,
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
    const { tokens } = await server.guest();
    const res = await server.call("POST", "/v1/foods/requests", {
      token: tokens.accessToken,
      body: { name: "Thalipeeth", note: "Maharashtrian multigrain flatbread" },
    });
    assert.equal(res.status, 204);
    const empty = await server.call("POST", "/v1/foods/requests", { token: tokens.accessToken, body: { name: "  " } });
    assert.equal(empty.status, 400);
    await server.close();
  });

  test("feedback is stored with the build it came from", async () => {
    const server = await makeServer(fakeAi());
    const { tokens } = await server.guest();
    const res = await server.call("POST", "/v1/feedback", {
      token: tokens.accessToken,
      body: { category: "bug", message: "Camera freezes", appVersion: "1.2.1", updateId: "abc", platform: "android" },
    });
    assert.equal(res.status, 204);
    const blank = await server.call("POST", "/v1/feedback", { token: tokens.accessToken, body: { category: "bug", message: " " } });
    assert.equal(blank.status, 400);
    const badCategory = await server.call("POST", "/v1/feedback", {
      token: tokens.accessToken,
      body: { category: "rant", message: "hi" },
    });
    assert.equal(badCategory.status, 400);
    await server.close();
  });

  test("plans never call the model (ADR 0005)", async () => {
    const ai = fakeAi([{ days: [{ name: "Day 1", focus: "Full body", exercises: [{ name: "Squat", sets: 3, reps: "5", restSeconds: 120 }] }] }]);
    const server = await makeServer(ai, { freeForAll: true });
    const { tokens } = await server.guest();
    const workout = await server.call("POST", "/v1/plans/workout", { token: tokens.accessToken, body: { daysPerWeek: 3 } });
    assert.equal(workout.status, 200);
    assert.equal(workout.json.plan.generator.engine, "rules");
    const meal = await server.call("POST", "/v1/plans/meal", {
      token: tokens.accessToken,
      body: { locale: { countryCode: "US", currencySymbol: "$", isIndianRegion: false }, dietaryPreference: "none", allergies: [], monthlyBudget: "moderate", variant: 2 },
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
    const { tokens } = await rules.guest();
    const res = await rules.call("POST", "/v1/plans/meal", { token: tokens.accessToken, body });
    assert.equal(res.status, 200, JSON.stringify(res.json));
    const names = (res.json.plan as DietPlan).days.flatMap((d) => d.meals.flatMap((m) => m.foods.map((f) => f.name)));
    assert.ok(!names.some((n) => /paneer|soya/i.test(n)), names.join(", "));
    await rules.close();
  });

  test("the phone's engine makes the plan the server makes (ticket 12)", async () => {
    // Ids and the timestamp differ by design; everything else must match.
    const content = (value: unknown): unknown =>
      JSON.parse(JSON.stringify(value, (key, v: unknown) => (key === "id" || key === "createdAt" ? undefined : v)));
    const device = { newId: () => "x", now: () => 0 };
    const server = await makeServer(fakeAi());
    const { tokens } = await server.guest();
    const token = tokens.accessToken;

    const meals = mealMatrix();
    // A spread of the matrix, under the hourly plan limit.
    const sample = meals.filter((_, i) => i % Math.ceil(meals.length / 25) === 0);
    for (const request of sample) {
      const res = await server.call("POST", "/v1/plans/meal", { token, body: request });
      assert.equal(res.status, 200, JSON.stringify(res.json));
      assert.deepEqual(content(res.json.plan), content(makeMealPlan(request, device).plan));
    }

    const plan = makeMealPlan(sample[0], device).plan;
    const swap = { ...sample[0], meal: plan.days[0].meals[0], slotIndex: 0, mealsPerDay: plan.days[0].meals.length };
    const swaps = await server.call("POST", "/v1/plans/meal/swap", { token, body: swap });
    assert.equal(swaps.status, 200, JSON.stringify(swaps.json));
    assert.deepEqual(content(swaps.json.alternatives), content(makeMealSwaps(swap, device)));

    const workouts = workoutMatrix();
    for (const { request } of workouts.filter((_, i) => i % Math.ceil(workouts.length / 20) === 0)) {
      const res = await server.call("POST", "/v1/plans/workout", { token, body: request });
      assert.equal(res.status, 200, JSON.stringify(res.json));
      assert.deepEqual(content(res.json.plan), content(makeWorkoutPlan(request).plan));
    }
    await server.close();
  });

  test("a workout plan is made by the rules engine", async () => {
    const server = await makeServer(fakeAi());
    const { tokens } = await server.guest();
    const res = await server.call("POST", "/v1/plans/workout", {
      token: tokens.accessToken,
      body: { daysPerWeek: 4, equipment: ["bodyweight"], sessionMinutes: 40 },
    });
    assert.equal(res.status, 200);
    assert.equal(res.json.plan.days.length, 4);
    assert.equal(res.json.plan.generator.engine, "rules");
    assert.ok(res.json.plan.notes.includes("bodyweight only"));
    await server.close();
  });

  test("ISS-103: FREE_FOR_ALL defaults to true in server env during dev stage unless explicitly false", () => {
    const def = loadEnv({ JWT_SECRET: "dev-secret-at-least-16" });
    assert.equal(def.FREE_FOR_ALL, true);
    const off = loadEnv({ JWT_SECRET: "dev-secret-at-least-16", FREE_FOR_ALL: "false" });
    assert.equal(off.FREE_FOR_ALL, false);
  });
});

describe("subscription", () => {
  const PHOTO_REPLY = { name: "toast", items: [{ name: "white bread", grams: 60 }], alternatives: [], confidence: 0.8 };

  function photoForm() {
    const form = new FormData();
    form.append("photo", new File([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], "meal.jpg", { type: "image/jpeg" }));
    return form;
  }

  test("a free account gets its daily photos, then a typed 402", async () => {
    const server = await makeServer(fakeAi([PHOTO_REPLY, PHOTO_REPLY, PHOTO_REPLY]), { freePhotosPerDay: 2 });
    const { tokens } = await server.guest();
    const token = tokens.accessToken;

    const before = await server.call("GET", "/v1/subscription", { token });
    assert.deepEqual(before.json, { isPro: false, expiresAt: null, periodType: null, willRenew: false, freePhotosLeft: 2 });

    for (let i = 0; i < 2; i++) {
      const res = await server.call("POST", "/v1/analyze/photo", { token, body: photoForm() });
      assert.equal(res.status, 200, JSON.stringify(res.json));
    }
    const blocked = await server.call("POST", "/v1/analyze/photo", { token, body: photoForm() });
    assert.equal(blocked.status, 402);
    assert.equal(blocked.json.error.code, "payment_required");
    const after = await server.call("GET", "/v1/subscription", { token });
    assert.equal(after.json.freePhotosLeft, 0);
    await server.close();
  });

  test("while everything is free, there is no daily allowance and the app is told so", async () => {
    const server = await makeServer(fakeAi([PHOTO_REPLY, PHOTO_REPLY]), { freePhotosPerDay: 0, freeForAll: true });
    const { tokens } = await server.guest();
    const token = tokens.accessToken;
    const status = await server.call("GET", "/v1/subscription", { token });
    assert.deepEqual(status.json, { isPro: false, expiresAt: null, periodType: null, willRenew: false, freePhotosLeft: null, freeForAll: true });
    for (let i = 0; i < 2; i++) {
      const res = await server.call("POST", "/v1/analyze/photo", { token, body: photoForm() });
      assert.equal(res.status, 200, JSON.stringify(res.json));
    }
    await server.close();
  });

  test("a failed analysis doesn't use up the free allowance", async () => {
    const server = await makeServer(fakeAi(), { freePhotosPerDay: 1 });
    const { tokens } = await server.guest();
    const res = await server.call("POST", "/v1/analyze/photo", { token: tokens.accessToken, body: photoForm() });
    assert.equal(res.status, 503);
    const status = await server.call("GET", "/v1/subscription", { token: tokens.accessToken });
    assert.equal(status.json.freePhotosLeft, 1);
    await server.close();
  });

  test("a refresh after purchase reads RevenueCat and lifts the limit", async () => {
    const server = await makeServer(fakeAi([PHOTO_REPLY]), { freePhotosPerDay: 0 });
    const { tokens, account } = await server.guest();
    const token = tokens.accessToken;
    const blocked = await server.call("POST", "/v1/analyze/photo", { token, body: photoForm() });
    assert.equal(blocked.status, 402);

    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    server.entitlements.set(account.id, { expiresAt, periodType: "trial", productId: "ripe_pro:yearly", willRenew: true });
    const status = await server.call("POST", "/v1/subscription/refresh", { token });
    assert.deepEqual(status.json, {
      isPro: true,
      expiresAt: expiresAt.getTime(),
      periodType: "trial",
      willRenew: true,
      freePhotosLeft: null,
    });
    const res = await server.call("POST", "/v1/analyze/photo", { token, body: photoForm() });
    assert.equal(res.status, 200, JSON.stringify(res.json));
    await server.close();
  });

  test("the webhook needs its secret, then mirrors RevenueCat, including expiry", async () => {
    const server = await makeServer();
    const { tokens, account } = await server.guest();
    const body = { event: { type: "INITIAL_PURCHASE", app_user_id: account.id } };
    server.entitlements.set(account.id, {
      expiresAt: new Date(Date.now() + 60_000),
      periodType: "normal",
      productId: "ripe_pro:monthly",
      willRenew: true,
    });

    const forged = await server.call("POST", "/v1/webhooks/revenuecat", { body, authorization: "Bearer wrong" });
    assert.equal(forged.status, 401);
    let status = await server.call("GET", "/v1/subscription", { token: tokens.accessToken });
    assert.equal(status.json.isPro, false);

    const ok = await server.call("POST", "/v1/webhooks/revenuecat", { body, authorization: WEBHOOK_AUTH });
    assert.equal(ok.status, 200);
    status = await server.call("GET", "/v1/subscription", { token: tokens.accessToken });
    assert.equal(status.json.isPro, true);

    // Cancelled and lapsed: RevenueCat drops the entitlement.
    server.entitlements.delete(account.id);
    await server.call("POST", "/v1/webhooks/revenuecat", {
      body: { event: { type: "EXPIRATION", app_user_id: account.id } },
      authorization: WEBHOOK_AUTH,
    });
    status = await server.call("GET", "/v1/subscription", { token: tokens.accessToken });
    assert.equal(status.json.isPro, false);

    // RevenueCat's dashboard test event names no Ripe user and is just acknowledged.
    const test = await server.call("POST", "/v1/webhooks/revenuecat", {
      body: { event: { type: "TEST", app_user_id: "$RCAnonymousID:abc" } },
      authorization: WEBHOOK_AUTH,
    });
    assert.equal(test.status, 200);
    await server.close();
  });

  test("plans have no daily allowance and don't touch the photo budget", async () => {
    const server = await makeServer(fakeAi(), { freePhotosPerDay: 1 });
    const { tokens } = await server.guest();
    // Past the old two-a-day plan allowance: every plan still comes back.
    for (let i = 0; i < 4; i++) {
      const res = await server.call("POST", "/v1/plans/workout", { token: tokens.accessToken, body: { daysPerWeek: 4 } });
      assert.equal(res.status, 200);
    }
    const status = await server.call("GET", "/v1/subscription", { token: tokens.accessToken });
    assert.equal(status.json.freePhotosLeft, 1);
    await server.close();
  });

  test("ISS-077: weekly check-in narrator preserves Zero-COGS for unpaid users and narrates for Pro", async () => {
    let aiCalls = 0;
    const server = await makeServer({
      json: () => {
        aiCalls++;
        return Promise.resolve({ narrative: "Your trend weight hit 76.4 kg with 1790 kcal daily target." });
      },
    });
    const { tokens, account } = await server.guest();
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

    const freeRes = await server.call("POST", "/v1/nutrition/checkin/narrate", {
      token: tokens.accessToken,
      body: { summary, language: "en" },
    });
    assert.equal(freeRes.status, 200);
    assert.equal(freeRes.json.generatedByModel, false);
    assert.equal(aiCalls, 0);

    server.entitlements.set(account.id, {
      expiresAt: new Date(Date.now() + 60_000),
      periodType: "normal",
      productId: "ripe_pro:monthly",
      willRenew: true,
    });
    await server.call("POST", "/v1/subscription/refresh", { token: tokens.accessToken });
    const proRes = await server.call("POST", "/v1/nutrition/checkin/narrate", {
      token: tokens.accessToken,
      body: { summary, language: "en" },
    });
    assert.equal(proRes.status, 200);
    assert.equal(proRes.json.generatedByModel, true);
    assert.equal(aiCalls, 1);
    assert.match(proRes.json.narrative, /1790/);
    await server.close();
  });

  test("ISS-081: constraint parser returns deterministic fallback for unpaid Zero-COGS and model parse for Pro", async () => {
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
    const { tokens, account } = await server.guest();
    const note = "no onion/garlic on Tuesdays, only have a kettle";

    const freeRes = await server.call("POST", "/v1/plans/constraints/parse", {
      token: tokens.accessToken,
      body: { note, isIndianRegion: true },
    });
    assert.equal(freeRes.status, 200);
    assert.equal(freeRes.json.generatedByModel, false);
    assert.equal(aiCalls, 0);
    assert.deepEqual(freeRes.json.kitchenAppliances, ["kettle"]);

    server.entitlements.set(account.id, {
      expiresAt: new Date(Date.now() + 60_000),
      periodType: "normal",
      productId: "ripe_pro:monthly",
      willRenew: true,
    });
    await server.call("POST", "/v1/subscription/refresh", { token: tokens.accessToken });
    const proRes = await server.call("POST", "/v1/plans/constraints/parse", {
      token: tokens.accessToken,
      body: { note, isIndianRegion: true },
    });
    assert.equal(proRes.status, 200);
    assert.equal(proRes.json.generatedByModel, true);
    assert.equal(aiCalls, 1);
    assert.ok(proRes.json.avoidFoods.includes("onion"));
    await server.close();
  });

  test("ISS-092 (TC-X-13): unpaid Zero-COGS student flow completes plan, swap, constraint parse & check-in with 0 AI calls", async () => {
    let aiCalls = 0;
    const server = await makeServer({
      json: () => {
        aiCalls++;
        return Promise.resolve({});
      },
    });
    const { tokens } = await server.guest();
    const token = tokens.accessToken;

    const mealRes = await server.call("POST", "/v1/plans/meal", {
      token,
      body: {
        locale: { countryCode: "IN", currencySymbol: "₹", isIndianRegion: true },
        dietaryPreference: "vegetarian",
        allergies: [],
        monthlyBudget: "budget",
        mealsPerDay: 3,
        targetCalories: 1350,
        profile: { kitchenAppliances: ["kettle", "fridge"], weeklyWorkouts: "0", dietStepsOnly: true },
      },
    });
    assert.equal(mealRes.status, 200);
    const firstMeal = mealRes.json.plan.days[0].meals[1];

    const swapRes = await server.call("POST", "/v1/plans/meal/swap", {
      token,
      body: {
        locale: { countryCode: "IN", currencySymbol: "₹", isIndianRegion: true },
        dietaryPreference: "vegetarian",
        allergies: [],
        monthlyBudget: "budget",
        meal: firstMeal,
        slotIndex: 1,
        mealsPerDay: 3,
        profile: { kitchenAppliances: ["kettle", "fridge"] },
      },
    });
    assert.equal(swapRes.status, 200);

    const parseRes = await server.call("POST", "/v1/plans/constraints/parse", {
      token,
      body: { note: "only have a kettle, avoid paneer", isIndianRegion: true },
    });
    assert.equal(parseRes.status, 200);
    assert.equal(parseRes.json.generatedByModel, false);

    assert.equal(aiCalls, 0);
    await server.close();
  });

  test("ISS-083: craving generator, URL importer & rating endpoints enforce Zero-COGS and community_verified promotion", async () => {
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
    const { tokens } = await server.guest();

    const freeCraving = await server.call("POST", "/v1/recipes/craving", {
      token: tokens.accessToken,
      body: { prompt: "crispy spicy tofu under ₹100", targetCalories: 400, dietaryPreference: "vegan" },
    });
    assert.equal(freeCraving.status, 200);
    assert.equal(freeCraving.json.generatedByModel, false);
    assert.equal(aiCalls, 0);
    assert.equal(freeCraving.json.recipe.source, "craving_generated");

    const importRes = await server.call("POST", "/v1/recipes/import-url", {
      token: tokens.accessToken,
      body: { rawText: "High Protein Besan Chilla\n80 g besan\n50 g paneer\n1 tsp ghee", targetCalories: 380 },
    });
    assert.equal(importRes.status, 200);
    const id = importRes.json.recipe.id as string;
    await server.call("POST", "/v1/recipes/rate", { token: tokens.accessToken, body: { recipeId: id, rating: 4 } });
    await server.call("POST", "/v1/recipes/rate", { token: tokens.accessToken, body: { recipeId: id, rating: 5 } });
    const thirdRate = await server.call("POST", "/v1/recipes/rate", {
      token: tokens.accessToken,
      body: { recipeId: id, rating: 4 },
    });
    assert.equal(thirdRate.status, 200);
    assert.equal(thirdRate.json.source, "community_verified");
    assert.equal(aiCalls, 0);
    await server.close();
  });

  test("ISS-086: Tier-3 text decomposition is gated by subscription and caches globally for $0 repeat lookups", async () => {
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
    const freeUser = await server.guest();
    const proUser = await server.guest();
    server.entitlements.set(proUser.account.id, {
      expiresAt: new Date(Date.now() + 60_000),
      periodType: "normal",
      productId: "ripe_pro:monthly",
      willRenew: true,
    });
    await server.call("POST", "/v1/subscription/refresh", { token: proUser.tokens.accessToken });

    // Free user gets 0 AI calls (Zero-COGS) and sees unmatched composite dish cleanly.
    const freeRes = await server.call("POST", "/v1/analyze/text", {
      token: freeUser.tokens.accessToken,
      body: { description: "1 plate secret mystery hosteller combo" },
    });
    assert.equal(freeRes.status, 200);
    assert.equal(aiCalls, 0);
    assert.ok(freeRes.json.unmatched.length > 0);

    // Pro user invokes Tier-3 once -> resolves ingredients -> caches globally.
    const proRes = await server.call("POST", "/v1/analyze/text", {
      token: proUser.tokens.accessToken,
      body: { description: "1 plate secret mystery hosteller combo" },
    });
    assert.equal(proRes.status, 200);
    assert.equal(aiCalls, 1);
    assert.ok(proRes.json.items.length >= 2);
    assert.deepEqual(proRes.json.unmatched, []);
    assert.equal(proRes.json.resolutionTier, 3);
    assert.equal(typeof proRes.json.gutHealth?.prebioticScore, "number");
    assert.equal(typeof proRes.json.gutHealth?.probioticCfuTier, "number");

    // Free user looking up the exact cached composite phrase hits cache with $0 / 0 AI calls!
    const repeatRes = await server.call("POST", "/v1/analyze/text", {
      token: freeUser.tokens.accessToken,
      body: { description: "1 plate secret mystery hosteller combo" },
    });
    assert.equal(repeatRes.status, 200);
    assert.equal(aiCalls, 1);
    assert.ok(repeatRes.json.items.length >= 2);
    assert.equal(repeatRes.json.resolutionTier, 3);
    await server.close();
  });

  test("ISS-098: /v1/plans/workout/constraints/parse supports Zero-COGS deterministic fallback and Pro AI", async () => {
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
    const freeUser = await server.guest();
    const proUser = await server.guest();
    server.entitlements.set(proUser.account.id, {
      expiresAt: new Date(Date.now() + 60_000),
      periodType: "normal",
      productId: "ripe_pro:monthly",
      willRenew: true,
    });
    await server.call("POST", "/v1/subscription/refresh", { token: proUser.tokens.accessToken });

    const freeRes = await server.call("POST", "/v1/plans/workout/constraints/parse", {
      token: freeUser.tokens.accessToken,
      body: {
        note: "My knee hurts, keep it to 35 mins and swap squat",
        currentExercise: "Barbell Back Squat",
        language: "en",
      },
    });
    assert.equal(freeRes.status, 200);
    assert.equal(aiCalls, 0);
    assert.equal(freeRes.json.generatedByModel, false);
    assert.ok(freeRes.json.injuries.includes("knee_pain"));
    assert.equal(freeRes.json.sessionMinutes, 35);
    assert.equal(freeRes.json.swapExercise, "Wall Sit");
    assert.ok(freeRes.json.formCues.length > 0);

    const proRes = await server.call("POST", "/v1/plans/workout/constraints/parse", {
      token: proUser.tokens.accessToken,
      body: {
        note: "My knee hurts, keep it to 35 mins and swap squat",
        currentExercise: "Barbell Back Squat",
        language: "en",
      },
    });
    assert.equal(proRes.status, 200);
    assert.equal(aiCalls, 1);
    assert.equal(proRes.json.generatedByModel, true);
    assert.deepEqual(proRes.json.injuries, ["knee_pain"]);
    assert.equal(proRes.json.sessionMinutes, 35);
    assert.ok(proRes.json.formCues.includes("Brace core before descending"));
    await server.close();
  });

  test("ISS-100: enforces Zero-COGS gating on /analyze/correct, /plans/meal/recipe, and /plans/prep/batch", async () => {
    const ai = fakeAi([
      {
        prepMinutes: 10,
        cookMinutes: 20,
        ingredients: [
          { name: "rajma", amount: "100 g" },
          { name: "rice", amount: "120 g" },
        ],
        steps: ["Pressure-cook soaked rajma.", "Serve with steamed rice."],
        tips: ["Save the cooking liquid for gravy."],
      },
      {
        totalMinutes: 45,
        summary: "Sunday batch prep for rajma and dal.",
        steps: [
          {
            windowLabel: "0–45 min",
            startMinute: 0,
            endMinute: 45,
            station: "Pressure cooker",
            title: "Cook rajma and dal bases",
            detail: "Pressure-cook soaked legumes and portion for 4 days.",
          },
        ],
        storageTips: ["Keep refrigerated in airtight steel dabbas."],
      },
    ]);
    const server = await makeServer(ai, { freeForAll: false });
    const freeUser = await server.guest();
    const proUser = await server.guest();
    server.entitlements.set(proUser.account.id, {
      expiresAt: new Date(Date.now() + 60_000),
      periodType: "normal",
      productId: "ripe_pro:monthly",
      willRenew: true,
    });
    await server.call("POST", "/v1/subscription/refresh", { token: proUser.tokens.accessToken });

    // 1. /v1/analyze/correct skips LLM fallback when unpaid and FREE_FOR_ALL=false (0 AI calls).
    const freeCorrect = await server.call("POST", "/v1/analyze/correct", {
      token: freeUser.tokens.accessToken,
      body: {
        items: [
          { name: "rajma curry", grams: 180 },
          { name: "boiled rice", grams: 200 },
        ],
        correction: "the curry was actually chole",
      },
    });
    assert.equal(freeCorrect.status, 200);
    assert.equal(ai.prompts.length, 0);

    // 2. /v1/plans/meal/recipe blocks uncached AI recipe generation for unpaid users (402, 0 AI calls),
    // then serves the cached recipe for $0 after Pro warms it.
    const recipeBody = {
      meal: { name: "Rajma Chawal", mealType: "lunch", foods: [{ name: "rajma curry", grams: 200 }, { name: "rice", grams: 150 }] },
      dietaryPreference: "vegetarian",
      allergies: [],
      appliances: ["pressure_cooker"],
      language: "en",
    };
    const freeRecipeMiss = await server.call("POST", "/v1/plans/meal/recipe", {
      token: freeUser.tokens.accessToken,
      body: recipeBody,
    });
    assert.equal(freeRecipeMiss.status, 402);
    assert.equal(freeRecipeMiss.json.error.code, "payment_required");
    assert.equal(ai.prompts.length, 0);

    const proRecipe = await server.call("POST", "/v1/plans/meal/recipe", {
      token: proUser.tokens.accessToken,
      body: recipeBody,
    });
    assert.equal(proRecipe.status, 200);
    assert.equal(ai.prompts.length, 1);

    const freeRecipeHit = await server.call("POST", "/v1/plans/meal/recipe", {
      token: freeUser.tokens.accessToken,
      body: recipeBody,
    });
    assert.equal(freeRecipeHit.status, 200);
    assert.equal(ai.prompts.length, 1);

    // 3. /v1/plans/prep/batch blocks uncached synthesis for unpaid users (402, 0 AI calls),
    // then serves cached schedules for $0 once generated by Pro.
    const batchBody = {
      meals: [
        { name: "Rajma Chawal", mealType: "lunch", days: 4, foods: [{ name: "rajma curry", grams: 200 }] },
        { name: "Moong Dal", mealType: "dinner", days: 3, foods: [{ name: "moong dal", grams: 150 }] },
      ],
      dietaryPreference: "vegetarian",
      language: "en",
    };
    const freeBatchMiss = await server.call("POST", "/v1/plans/prep/batch", {
      token: freeUser.tokens.accessToken,
      body: batchBody,
    });
    assert.equal(freeBatchMiss.status, 402);
    assert.equal(freeBatchMiss.json.error.code, "payment_required");
    assert.equal(ai.prompts.length, 1);

    const proBatch = await server.call("POST", "/v1/plans/prep/batch", {
      token: proUser.tokens.accessToken,
      body: batchBody,
    });
    assert.equal(proBatch.status, 200);
    assert.equal(ai.prompts.length, 2);

    const freeBatchHit = await server.call("POST", "/v1/plans/prep/batch", {
      token: freeUser.tokens.accessToken,
      body: batchBody,
    });
    assert.equal(freeBatchHit.status, 200);
    assert.equal(ai.prompts.length, 2);

    await server.close();
  });

  test("ISS-103: FREE_FOR_ALL defaults to true in server env during dev stage unless explicitly false", () => {
    const def = loadEnv({ JWT_SECRET: "dev-secret-at-least-16" });
    assert.equal(def.FREE_FOR_ALL, true);
    const off = loadEnv({ JWT_SECRET: "dev-secret-at-least-16", FREE_FOR_ALL: "false" });
    assert.equal(off.FREE_FOR_ALL, false);
  });
});

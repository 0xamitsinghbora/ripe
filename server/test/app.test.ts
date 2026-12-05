import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import type { SyncChange } from "../../shared/api";
import type { DietPlan } from "../../shared/plans";
import { fakeAi, makeServer, WEBHOOK_AUTH } from "./helpers";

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
    const server = await makeServer(ai);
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
    const server = await makeServer(ai);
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
});

describe("plans", () => {
  test("a meal plan falls back to the rules engine when the model is down", async () => {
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
    assert.equal(plan.meals.length, 3);
    assert.ok(Math.abs(plan.totalCalories - 2200) / 2200 <= 0.05, String(plan.totalCalories));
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
    assert.deepEqual(plan.meals.map((m) => m.mealType), ["breakfast", "snack", "lunch", "snack", "dinner"]);
    const snacks = [plan.meals[1]!, plan.meals[3]!].map((m) => m.foods.map((f) => f.name).sort().join("|"));
    assert.notEqual(snacks[0], snacks[1]);
    assert.ok(Math.abs(plan.totalCalories - 3000) / 3000 <= 0.05, String(plan.totalCalories));
    await server.close();
  });

  test("a plan meal's recipe follows the kitchen and language, and is written once for everyone", async () => {
    const reply = {
      prepMinutes: 10,
      cookMinutes: "25",
      ingredients: [{ name: "moong dal", amount: "60 g" }, "salt", { amount: "1 tsp" }],
      steps: ["Rinse the dal.", "  ", "Cook in a covered pot for 25 minutes."],
      tips: ["Soak overnight to cook faster."],
    };
    const ai = fakeAi([reply]);
    const server = await makeServer(ai);
    const body = {
      meal: { name: "Moong dal with roti", mealType: "lunch", foods: [{ name: "moong dal (cooked)", grams: 203 }, { name: "roti", grams: 80 }] },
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
      ingredients: [{ name: "moong dal", amount: "60 g" }, { name: "salt", amount: "" }],
      steps: ["Rinse the dal.", "Cook in a covered pot for 25 minutes."],
      tips: ["Soak overnight to cook faster."],
    });
    const prompt = ai.prompts[0]!;
    assert.match(prompt, /moong dal \(cooked\): 203 g/);
    assert.match(prompt, /ONLY: induction cooktop, mixer grinder/);
    assert.match(prompt, /JAIN/);
    assert.match(prompt, /peanuts/);
    assert.match(prompt, /Hindi/);

    // Another user, a few grams off: the cached recipe, no second model call.
    const second = await server.guest();
    const again = await server.call("POST", "/v1/plans/meal/recipe", {
      token: second.tokens.accessToken,
      body: { ...body, meal: { ...body.meal, foods: [{ name: "roti", grams: 78 }, { name: "Moong dal (cooked)", grams: 199 }] } },
    });
    assert.equal(again.status, 200, JSON.stringify(again.json));
    assert.deepEqual(again.json.recipe, res.json.recipe);
    assert.equal(ai.prompts.length, 1);

    // A different kitchen is a different recipe; the model is down, so it says so.
    const other = await server.call("POST", "/v1/plans/meal/recipe", {
      token: second.tokens.accessToken,
      body: { ...body, appliances: ["gas_stove", "pressure_cooker"] },
    });
    assert.equal(other.status, 503);
    assert.equal(ai.prompts.length, 2);
    await server.close();
  });

  test("a recipe reply without steps is not passed on", async () => {
    const server = await makeServer(fakeAi([{ ingredients: [{ name: "rice", amount: "60 g" }], steps: [] }]));
    const { tokens } = await server.guest();
    const res = await server.call("POST", "/v1/plans/meal/recipe", {
      token: tokens.accessToken,
      body: { meal: { name: "Rice", foods: [{ name: "rice", grams: 150 }] }, dietaryPreference: "none", allergies: [], language: "en" },
    });
    assert.equal(res.status, 503);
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
    const meal = planRes.json.plan.meals[1];
    assert.ok(meal.foods.every((f: { aisle?: string }) => typeof f.aisle === "string"));

    const res = await server.call("POST", "/v1/plans/meal/swap", {
      token: tokens.accessToken,
      body: { ...preferences, meal, slotIndex: 1, mealsPerDay: 3 },
    });
    assert.equal(res.status, 200, JSON.stringify(res.json));
    const alternatives = res.json.alternatives as { id: string; name: string; totalCalories: number; foods: { name: string }[] }[];
    assert.ok(alternatives.length >= 2, `only ${alternatives.length} alternatives`);

    const signature = (foods: { name: string }[]) => foods.map((f) => f.name).sort().join("|");
    const signatures = new Set(alternatives.map((a) => signature(a.foods)));
    assert.equal(signatures.size, alternatives.length, "alternatives repeat");
    assert.ok(!signatures.has(signature(meal.foods)), "the meal itself was offered");
    for (const alt of alternatives) {
      assert.ok(Math.abs(alt.totalCalories - meal.totalCalories) / meal.totalCalories <= 0.05, `${alt.totalCalories} vs ${meal.totalCalories}`);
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

  test("a workout plan uses the model's answer when it is well formed", async () => {
    const server = await makeServer(
      fakeAi([{ days: [{ name: "Day 1", focus: "Full body", exercises: [{ name: "Squat", sets: 3, reps: "5", restSeconds: 120 }] }] }])
    );
    const { tokens } = await server.guest();
    const res = await server.call("POST", "/v1/plans/workout", { token: tokens.accessToken, body: { daysPerWeek: 3 } });
    assert.equal(res.status, 200);
    assert.equal(res.json.plan.days[0].exercises[0].name, "Squat");
    await server.close();
  });

  test("with PLAN_ENGINE=rules, plans never call the model", async () => {
    const ai = fakeAi([{ days: [{ name: "Day 1", focus: "Full body", exercises: [{ name: "Squat", sets: 3, reps: "5", restSeconds: 120 }] }] }]);
    const server = await makeServer(ai, { planEngine: "rules" });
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

  test("a meal plan leaves out the foods the user doesn't want, and the model is told too", async () => {
    const body = {
      locale: { countryCode: "IN", currencySymbol: "₹", isIndianRegion: true },
      culinaryPreference: "indian",
      dietaryPreference: "vegetarian",
      allergies: [],
      monthlyBudget: "moderate",
      avoidFoods: ["paneer", "Soya"],
    };
    const rules = await makeServer(fakeAi(), { planEngine: "rules" });
    const { tokens } = await rules.guest();
    const res = await rules.call("POST", "/v1/plans/meal", { token: tokens.accessToken, body });
    assert.equal(res.status, 200, JSON.stringify(res.json));
    const names = (res.json.plan as DietPlan).meals.flatMap((m) => m.foods.map((f) => f.name));
    assert.ok(!names.some((n) => /paneer|soya/i.test(n)), names.join(", "));
    await rules.close();

    const ai = fakeAi();
    const model = await makeServer(ai);
    const guest = await model.guest();
    await model.call("POST", "/v1/plans/meal", { token: guest.tokens.accessToken, body });
    assert.match(ai.prompts[0] ?? "", /DOESN'T WANT: leave out paneer, Soya/);
    await model.close();
  });

  test("a workout plan falls back to the rules engine when the model is down", async () => {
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

  test("past the free plan allowance, workout plans come from the rules engine instead of the model", async () => {
    const modelPlan = { days: [{ name: "Day 1", focus: "Full body", exercises: [{ name: "Squat", sets: 3, reps: "5", restSeconds: 120 }] }] };
    const ai = fakeAi([modelPlan, modelPlan, modelPlan]);
    const server = await makeServer(ai);
    const { tokens } = await server.guest();
    for (let i = 0; i < 3; i++) {
      const res = await server.call("POST", "/v1/plans/workout", { token: tokens.accessToken, body: { daysPerWeek: 4 } });
      assert.equal(res.status, 200);
    }
    // Two free model plans a day; the rules engine made the third.
    assert.equal(ai.prompts.length, 2);
    await server.close();
  });
});

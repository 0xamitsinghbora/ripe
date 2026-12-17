import assert from "node:assert/strict";
import { test } from "node:test";
import type { ProfileData } from "../../shared/domain";
import { productVerdict, type ProductFacts } from "../../shared/nutrition/productVerdict";
import { loadProductSwaps } from "./loadProductSwaps";
import { verdictProfileOf } from "./verdictProfile";

const cola: ProductFacts = { name: "Cola", liquid: true, per100g: { kcal: 44, protein: 0, carbs: 11, fat: 0, sugar: 11 } };

void test("the verdict profile keeps only what the verdict uses", () => {
  const data = {
    goal: "lose",
    sex: "male",
    lifestyleConditions: ["pcos", "prediabetes"],
    dietaryPreference: "none",
    allergies: ["none", "soy", " "],
  } as unknown as ProfileData;
  assert.deepEqual(verdictProfileOf(data), { goal: "lose", conditions: ["prediabetes"], allergies: ["soy"] });
  assert.deepEqual(verdictProfileOf(undefined), {});
});

void test("swaps come from the server when it answers, else from the shared list", async () => {
  const verdict = productVerdict(cola, {});
  const fromServer = await loadProductSwaps(cola, verdict, {}, () =>
    Promise.resolve({ swaps: [{ name: "Jaljeera", why: "No sugar." }], generatedByModel: true })
  );
  assert.deepEqual(fromServer, [{ name: "Jaljeera", why: "No sugar." }]);

  const offline = await loadProductSwaps(cola, verdict, {}, () => Promise.reject(new Error("offline")));
  assert.ok(offline.length > 0);
  assert.ok(offline.some((s) => /nimbu/i.test(s.name)));
});

void test("a good pick asks the server for nothing", async () => {
  const chana: ProductFacts = { name: "Chana", per100g: { kcal: 370, protein: 22, carbs: 58, fat: 5, sugar: 2, fiber: 17 } };
  let calls = 0;
  const swaps = await loadProductSwaps(chana, productVerdict(chana, {}), {}, () => {
    calls++;
    return Promise.resolve({ swaps: [], generatedByModel: false });
  });
  assert.deepEqual(swaps, []);
  assert.equal(calls, 0);
});

void test("when fetchSwaps is omitted (barcode scans), swaps resolve locally without calling the server", async () => {
  const verdict = productVerdict(cola, {});
  const local = await loadProductSwaps(cola, verdict, {});
  assert.ok(local.length > 0);
  assert.ok(local.some((s) => /nimbu/i.test(s.name)));
});

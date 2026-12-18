import assert from "node:assert/strict";
import { test } from "node:test";
import type { ProfileData } from "../../shared/domain";
import type { ProductFacts } from "../../shared/nutrition/productVerdict";
import { ApiRequestError } from "../api/errors";
import { evaluateProductCheck } from "./loadProductSwaps";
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

void test("evaluateProductCheck uses server verdict and swaps, falling back to basic offline safety check", async () => {
  const serverResult = await evaluateProductCheck(cola, {}, true, () =>
    Promise.resolve({
      verdict: { level: "limit", healthScore: 22, reasons: [{ kind: "minus", text: "High sugar" }], concerns: ["sugar"] },
      swaps: [{ name: "Jaljeera", why: "No sugar." }],
      generatedByModel: true,
    })
  );
  assert.equal(serverResult.verdict.level, "limit");
  assert.deepEqual(serverResult.swaps, [{ name: "Jaljeera", why: "No sugar." }]);

  const offline = await evaluateProductCheck(
    { ...cola, ingredientsText: "Milk solids, sugar" },
    { diet: "vegan" },
    false,
    () => Promise.reject(new Error("offline"))
  );
  assert.equal(offline.verdict.level, "avoid");
  assert.deepEqual(offline.swaps, []);
  assert.equal(offline.requiresAuth, undefined);

  const unauth = await evaluateProductCheck(
    cola,
    {},
    true,
    () => Promise.reject(new ApiRequestError("unauthorized", "Sign in required", 401)),
  );
  assert.equal(unauth.requiresAuth, true);
  assert.deepEqual(unauth.swaps, []);
});

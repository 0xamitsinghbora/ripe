import assert from "node:assert/strict";
import { afterEach, describe, test } from "node:test";
import { E2E_BARCODE, E2E_COACH_ANSWER } from "../src/e2e/fixtures";
import { createScriptedAi } from "../src/e2e/scriptedAi";
import { e2eResponse } from "../src/e2e/stubFetch";
import { makeServer } from "./helpers";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

function useE2eNetwork(): void {
  globalThis.fetch = (input) => {
    const raw = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    return Promise.resolve(e2eResponse(new URL(raw)));
  };
}

// These are the answers .maestro/audit flows assert on; if one changes, change the flow too.
describe("e2e server", () => {
  test("answers the fixture barcode from the stub, without Open Food Facts", async () => {
    useE2eNetwork();
    const server = await makeServer(createScriptedAi());
    const res = await server.call("GET", `/v1/foods/barcode/${E2E_BARCODE}?locale=en-IN`);
    assert.equal(res.status, 200);
    assert.equal(res.json.product.fullName, "E2E Foods - Cream Biscuits");
    await server.close();
  });

  test("unknown barcodes are not found and other hosts are blocked", () => {
    assert.equal(e2eResponse(new URL("https://world.openfoodfacts.org/api/v2/product/123.json")).status, 200);
    assert.equal(e2eResponse(new URL("https://www.youtube.com/oembed")).status, 503);
  });

  test("scripted swaps for the biscuit include Roasted chana", async () => {
    const server = await makeServer(createScriptedAi());
    const res = await server.call("POST", "/v1/products/swaps", {
      body: {
        product: {
          name: "Cream Biscuits",
          per100g: { kcal: 480, protein: 6, carbs: 65, fat: 22, sugar: 32, saturatedFat: 11, sodiumMg: 480 },
          ingredientsText: "Wheat flour, sugar, palm oil, invert syrup, milk solids, salt",
        },
        profile: { goal: "lose" },
      },
    });
    assert.equal(res.status, 200);
    assert.equal(res.json.generatedByModel, true);
    assert.equal(res.json.swaps[0].name, "Roasted chana");
    await server.close();
  });

  test("the coach gives the scripted answer", async () => {
    const server = await makeServer(createScriptedAi());
    const res = await server.call("POST", "/v1/coach/ask", {
      body: {
        question: "What should I eat for breakfast?",
        persona: { name: "Maya", title: "Lean Coach" },
        context: { now: { time: "08:00", weekday: "Monday" }, profile: { sex: "male" }, today: { logged: [] } },
      },
    });
    assert.equal(res.status, 200);
    assert.equal(res.json.answer, E2E_COACH_ANSWER);
    await server.close();
  });

  test("prompts without a scripted reply fail like an unreachable model", async () => {
    await assert.rejects(createScriptedAi().json("anything", {}), /no scripted reply/);
  });
});

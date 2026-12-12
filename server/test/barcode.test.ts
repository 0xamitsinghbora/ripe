import assert from "node:assert/strict";
import { afterEach, describe, test } from "node:test";
import { barcodeProductToFood, type BarcodeProduct } from "../../shared/barcode";
import { cleanBarcode, extractRawNutrients, fetchOpenFoodFactsProduct } from "../src/food/off/openFoodFacts";
import { makeServer } from "./helpers";

const realFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = realFetch;
});

function mockFetch(handler: (url: URL, init?: RequestInit) => Response | Promise<Response>): string[] {
  const urls: string[] = [];
  globalThis.fetch = (input, init) => {
    const raw = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    urls.push(raw);
    return Promise.resolve(handler(new URL(raw), init));
  };
  return urls;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("Open Food Facts barcode lookup", () => {
  test("vitamin D reaches the app in IU and vitamin A as RAE (Open Food Facts gives grams)", () => {
    // A fortified milk: 1.1 µg vitamin D and 60 µg vitamin A per 100 g.
    const nutrients = extractRawNutrients({ "vitamin-d_100g": 0.0000011, "vitamin-a_100g": 0.00006 });
    assert.ok(Math.abs((nutrients.vitaminDD2D3InternationalUnits ?? 0) - 44) < 1e-9);
    assert.equal(nutrients.vitaminARae, 0.00006);
    assert.equal(nutrients.vitaminAIu, undefined);
  });

  test("cleanBarcode keeps only digits", () => {
    assert.equal(cleanBarcode(" 890-1058 001122\n"), "8901058001122");
    assert.equal(cleanBarcode("abc-xyz"), "");
    assert.equal(cleanBarcode("  "), "");
  });

  test("returns null without hitting network when barcode has no digits", async () => {
    const urls = mockFetch(() => jsonResponse({ status: 1 }));
    assert.equal(await fetchOpenFoodFactsProduct("no-digits", "en-IN"), null);
    assert.equal(urls.length, 0);
  });

  test("parses localized Indian SKU nutrition, serving size, and micronutrients", async () => {
    const urls = mockFetch((url) => {
      assert.equal(url.hostname, "world.openfoodfacts.org");
      assert.equal(url.pathname, "/api/v2/product/8901058851298.json");
      assert.equal(url.searchParams.get("cc"), "in");
      assert.equal(url.searchParams.get("lc"), "hi");
      return jsonResponse({
        status: 1,
        product: {
          product_name_hi: "मैगी मसाला नूडल्स",
          product_name_en: "Maggi Masala Noodles",
          brands: "Nestle",
          serving_size: "1 pack (70g)",
          image_front_url: "https://images.openfoodfacts.org/maggi.jpg",
          ingredients_text: "Wheat flour, palm oil, salt, spices",
          nutriments: {
            "energy-kcal_100g": 427,
            proteins_100g: "8.2",
            carbohydrates_100g: 63.5,
            fat_100g: 15.7,
            sugars_100g: "2.1",
            fiber_100g: 3.4,
            sodium_100g: "1.02",
            "saturated-fat_100g": 7.1,
            calcium_100g: "40",
          },
        },
      });
    });

    const product = await fetchOpenFoodFactsProduct(" 8901058851298 ", "hi-IN");
    assert.ok(product);
    assert.equal(urls.length, 1);
    assert.equal(product.barcode, "8901058851298");
    assert.equal(product.name, "मैगी मसाला नूडल्स");
    assert.equal(product.brand, "Nestle");
    assert.equal(product.fullName, "Nestle - मैगी मसाला नूडल्स");
    assert.equal(product.servingSize, "1 pack (70g)");
    assert.equal(product.servingGrams, 70);
    assert.equal(product.imageUrl, "https://images.openfoodfacts.org/maggi.jpg");
    assert.equal(product.ingredientsText, "Wheat flour, palm oil, salt, spices");
    assert.equal(product.caloriesPer100g, 427);
    assert.equal(product.noNutrition, undefined);
    assert.deepEqual(product.macrosPer100g, { protein: 8.2, fat: 15.7, carbs: 63.5 });
    assert.equal(product.caloriesPerServing, 299);
    assert.deepEqual(product.macrosPerServing, { protein: 5.7, fat: 11, carbs: 44.4 });
    assert.equal(product.nutrients.sugarsTotal, 2.1);
    assert.equal(product.nutrients.fiberTotalDietary, 3.4);
    assert.equal(product.nutrients.sodiumNa, 1.02);
    assert.equal(product.nutrients.calciumCa, 40);
  });

  test("falls back to .net mirror and derives kcal from macros when energy is absent", async () => {
    const urls = mockFetch((url) => {
      if (url.hostname === "world.openfoodfacts.org") {
        return new Response("upstream error", { status: 503 });
      }
      return jsonResponse({
        status: 1,
        product: {
          product_name: "Amul Gold Milk",
          serving_quantity: "250",
          nutriments: {
            proteins_100g: 3,
            carbohydrates_100g: 4.8,
            fat_100g: 6,
          },
        },
      });
    });

    const product = await fetchOpenFoodFactsProduct("8901262010016", "en-IN");
    assert.ok(product);
    assert.deepEqual(
      urls.map((u) => new URL(u).hostname),
      ["world.openfoodfacts.org", "world.openfoodfacts.net"]
    );
    assert.equal(product.servingGrams, 250);
    // 3*4 + 4.8*4 + 6*9 = 12 + 19.2 + 54 = 85.2 -> 85 kcal/100g
    assert.equal(product.caloriesPer100g, 85);
    assert.equal(product.caloriesPerServing, 213);
  });

  test("a product listed with no nutrition says so, so the app doesn't log 0 kcal", async () => {
    mockFetch(() =>
      jsonResponse({ status: 1, product: { product_name: "maggi", brands: "Nestlé", nutriments: { "nova-group": 4 } } })
    );
    const product = await fetchOpenFoodFactsProduct("8901058000290", "en-IN");
    assert.ok(product);
    assert.equal(product.name, "maggi");
    assert.equal(product.noNutrition, true);
    assert.equal(product.caloriesPer100g, 0);
  });

  test("a listed zero (water, diet soda) still counts as nutrition", async () => {
    mockFetch(() =>
      jsonResponse({ status: 1, product: { product_name: "Mineral water", nutriments: { "energy-kcal_100g": 0, fat_100g: 0 } } })
    );
    const product = await fetchOpenFoodFactsProduct("8901058000290", "en-IN");
    assert.equal(product?.noNutrition, undefined);
  });

  test("returns null when both mirrors report status 0 or fail", async () => {
    const urls = mockFetch(() => jsonResponse({ status: 0 }));
    assert.equal(await fetchOpenFoodFactsProduct("8900000000000", "en-IN"), null);
    assert.equal(urls.length, 2);
  });
});

describe("shared barcode conversion", () => {
  test("barcodeProductToFood maps OFF product into Food domain record", () => {
    const product: BarcodeProduct = {
      barcode: "8901491101837",
      name: "Plain Salted Chips",
      brand: "Lay's",
      fullName: "Lay's - Plain Salted Chips",
      servingSize: "28 g",
      servingGrams: 28,
      macrosPer100g: { protein: 6.7, fat: 33.3, carbs: 53.3 },
      macrosPerServing: { protein: 1.9, fat: 9.3, carbs: 14.9 },
      nutrients: { fiberTotalDietary: 4.1, sodiumNa: 0.55 },
      caloriesPer100g: 540,
      caloriesPerServing: 151,
      cachedAt: 1_700_000_000_000,
    };

    const food = barcodeProductToFood(product);
    assert.deepEqual(food.identity, { source: "off", id: "8901491101837" });
    assert.deepEqual(food.name, { en: "Lay's - Plain Salted Chips" });
    assert.deepEqual(food.macroNutrients, { protein: 6.7, fat: 33.3, carbs: 53.3 });
    assert.equal(food.nutrients.energy, 540);
    assert.equal(food.nutrients.protein, 6.7);
    assert.equal(food.nutrients.totalLipidFat, 33.3);
    assert.equal(food.nutrients.carbohydrateByDifference, 53.3);
    assert.equal(food.nutrients.fiberTotalDietary, 4.1);
    assert.equal(food.nutrients.sodiumNa, 0.55);
  });
});

describe("GET /v1/foods/barcode/:code", () => {
  test("validates input, handles 404, and caches found products across requests", async () => {
    const server = await makeServer();
    const { tokens } = await server.guest();

    const invalid = await server.call("GET", "/v1/foods/barcode/not-a-barcode", {
      token: tokens.accessToken,
    });
    assert.equal(invalid.status, 400);
    assert.equal(invalid.json.error.code, "bad_request");

    let fetchCount = 0;
    mockFetch((url) => {
      fetchCount++;
      if (url.pathname.includes("0000000000000")) {
        return jsonResponse({ status: 0 });
      }
      return jsonResponse({
        status: 1,
        product: {
          product_name: "Amul Taaza Milk",
          brands: "Amul",
          serving_size: "200 ml",
          nutriments: {
            "energy-kcal_100g": 58,
            proteins_100g: 3,
            carbohydrates_100g: 4.7,
            fat_100g: 3,
          },
        },
      });
    });

    const missing = await server.call("GET", "/v1/foods/barcode/0000000000000?locale=en-IN", {
      token: tokens.accessToken,
    });
    assert.equal(missing.status, 404);
    assert.equal(missing.json.error.code, "not_found");
    assert.equal(fetchCount, 2); // tried .org and .net

    fetchCount = 0;
    const first = await server.call("GET", "/v1/foods/barcode/8901262150101?locale=en-IN", {
      token: tokens.accessToken,
    });
    assert.equal(first.status, 200, JSON.stringify(first.json));
    assert.equal(first.json.product.fullName, "Amul - Amul Taaza Milk");
    assert.equal(first.json.product.servingGrams, 200);
    assert.equal(fetchCount, 1);

    // Second lookup (even by another user) hits the server cache without hitting Open Food Facts.
    const other = await server.guest();
    const second = await server.call("GET", "/v1/foods/barcode/8901262150101?locale=en-IN", {
      token: other.tokens.accessToken,
    });
    assert.equal(second.status, 200);
    assert.equal(second.json.product.barcode, "8901262150101");
    assert.equal(fetchCount, 1);

    await server.close();
  });
});

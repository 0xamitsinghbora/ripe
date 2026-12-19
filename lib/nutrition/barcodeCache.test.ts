import assert from "node:assert/strict";
import { test } from "node:test";
import { barcodeProductToFood, type BarcodeProduct } from "../../shared/barcode";
import {
  BARCODE_CACHE_PREFIX,
  cleanBarcode,
  lookupBarcodeWithCache,
  productFromLabel,
  readCachedBarcode,
  rememberBarcodeProduct,
  type BarcodeStore,
} from "./barcodeCache";

function memoryStore(): BarcodeStore {
  const data = new Map<string, string>();
  return {
    getString: (key) => data.get(key),
    set: (key, value) => {
      data.set(key, value);
    },
  };
}

function makeProduct(barcode: string, name = `Product ${barcode}`): BarcodeProduct {
  return {
    barcode,
    name,
    brand: "Brand",
    fullName: `Brand - ${name}`,
    servingSize: "30 g",
    servingGrams: 30,
    macrosPer100g: { protein: 10, fat: 5, carbs: 60 },
    macrosPerServing: { protein: 3, fat: 1.5, carbs: 18 },
    nutrients: { fiberTotalDietary: 4 },
    caloriesPer100g: 325,
    caloriesPerServing: 98,
    cachedAt: 1_700_000_000_000,
  };
}

void test("cleanBarcode strips formatting and whitespace", () => {
  assert.equal(cleanBarcode(" 890-1058 001122 "), "8901058001122");
  assert.equal(cleanBarcode("abc"), "");
});

void test("lookupBarcodeWithCache caches server hits and avoids duplicate API calls", async () => {
  const store = memoryStore();
  let calls = 0;
  const fetchProduct = (code: string, locale: string) => {
    calls++;
    assert.equal(code, "8901058851298");
    assert.equal(locale, "en-IN");
    return Promise.resolve(makeProduct(code, "Noodles"));
  };

  const first = await lookupBarcodeWithCache(store, fetchProduct, " 8901058-851298 ", "en-IN");
  assert.equal(first.name, "Noodles");
  assert.equal(calls, 1);

  const second = await lookupBarcodeWithCache(store, fetchProduct, "8901058851298", "en-IN");
  assert.equal(second.name, "Noodles");
  assert.equal(calls, 1);
  assert.equal(readCachedBarcode(store, "8901058851298")?.name, "Noodles");
});

void test("corrupt cache entries are ignored cleanly and barcodeProductToFood preserves nutrition", () => {
  const store = memoryStore();
  store.set(`${BARCODE_CACHE_PREFIX}111`, "{bad-json");
  assert.equal(readCachedBarcode(store, "111"), null);

  rememberBarcodeProduct(store, makeProduct("222", "Curd"));
  const cached = readCachedBarcode(store, "222");
  assert.ok(cached);
  const food = barcodeProductToFood(cached);
  assert.equal(food.identity.source, "off");
  assert.equal(food.identity.id, "222");
  assert.equal(food.nutrients.energy, 325);
});

test("productFromLabel: a photographed pack is found by its barcode next time", async () => {
  const store = memoryStore();
  const product = productFromLabel(
    "8901 2345 67890",
    "Protein bar",
    { servingGrams: 50, per100g: { kcal: 400, protein: 30, carbs: 40, fat: 12, sugar: 8, sodiumMg: 250 } },
    1,
  );
  assert.equal(product.caloriesPerServing, 200);
  assert.equal(product.nutrients.sodiumNa, 0.25);
  assert.equal(product.nutrients.fiberTotalDietary, undefined);
  rememberBarcodeProduct(store, product);
  const found = await lookupBarcodeWithCache(store, () => Promise.reject(new Error("offline")), "8901234567890");
  assert.equal(found.name, "Protein bar");
});

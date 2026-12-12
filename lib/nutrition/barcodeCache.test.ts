import assert from "node:assert/strict";
import { test } from "node:test";
import { barcodeProductToFood, type BarcodeProduct } from "../../shared/barcode";
import {
  BARCODE_CACHE_PREFIX,
  BARCODE_RECENT_KEY,
  MAX_RECENT_BARCODES,
  cleanBarcode,
  getCachedBarcodeProducts,
  lookupBarcodeWithCache,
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
  assert.equal(getCachedBarcodeProducts(store).length, 1);
});

void test("recent barcode history keeps newest first, deduplicates, and caps at MAX_RECENT_BARCODES", () => {
  const store = memoryStore();
  for (let i = 0; i < MAX_RECENT_BARCODES + 5; i++) {
    rememberBarcodeProduct(store, makeProduct(String(1000 + i)));
  }

  let recent = getCachedBarcodeProducts(store);
  assert.equal(recent.length, MAX_RECENT_BARCODES);
  assert.equal(recent[0]?.barcode, String(1000 + MAX_RECENT_BARCODES + 4));
  assert.ok(!recent.some((p) => p.barcode === "1000"));

  // Re-scanning an older cached item moves it to the top without creating duplicates.
  rememberBarcodeProduct(store, makeProduct("1010", "Updated"));
  recent = getCachedBarcodeProducts(store);
  assert.equal(recent.length, MAX_RECENT_BARCODES);
  assert.equal(recent[0]?.barcode, "1010");
  assert.equal(recent[0]?.name, "Updated");
});

void test("corrupt cache entries are ignored cleanly and barcodeProductToFood preserves nutrition", () => {
  const store = memoryStore();
  store.set(BARCODE_RECENT_KEY, "{bad-json");
  assert.deepEqual(getCachedBarcodeProducts(store), []);

  store.set(BARCODE_RECENT_KEY, JSON.stringify(["111", "222"]));
  store.set(`${BARCODE_CACHE_PREFIX}111`, "{bad-json");
  rememberBarcodeProduct(store, makeProduct("222", "Curd"));
  const recent = getCachedBarcodeProducts(store);
  assert.deepEqual(recent.map((p) => p.barcode), ["222"]);

  assert.ok(recent[0]);
  const food = barcodeProductToFood(recent[0]);
  assert.equal(food.identity.source, "off");
  assert.equal(food.identity.id, "222");
  assert.equal(food.nutrients.energy, 325);
});

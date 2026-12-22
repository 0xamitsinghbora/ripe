/**
 * Offline cache-warmer for common packaged product swaps using the multi-key
 * Gemini batcher (works on free and paid keys) so repeat scans hit
 * `lookup_cache` with $0 live AI cost.
 *
 *   npm --prefix server run cache:warm -- --dry-run
 *   npm --prefix server run cache:warm -- --live
 *   npm --prefix server run cache:warm -- --live --keys-file keys.txt
 */
import { existsSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { GoogleGenAI } from "@google/genai";
import type { ProductSwapsRequest } from "../../../shared/api";
import { fnv1a32, normalizeName } from "../../../shared/math";
import { DEFAULT_MODEL } from "../../src/ai/model";
import { maskApiKey, parseApiKeys, runMultiKeyBatch } from "../../src/ai/multiKeyBatcher";
import parseModelJson from "../../src/ai/parseModelJson";
import { productSwapsPrompt } from "../../src/ai/prompts";
import { PRODUCT_SWAPS_SCHEMA } from "../../src/ai/schemas";
import { openDb } from "../../src/db/client";
import { productVerdict } from "../../src/nutrition/productVerdict";
import { createLookupCache } from "../../src/services/cache";

const { values: args } = parseArgs({
  options: {
    "dry-run": { type: "boolean", default: false },
    live: { type: "boolean", default: false },
    model: { type: "string" },
    keys: { type: "string" },
    "keys-file": { type: "string" },
    "concurrency-per-key": { type: "string", default: "2" },
    "rpm-per-key": { type: "string", default: "0" },
  },
});

const COMMON_PRODUCTS: ProductSwapsRequest[] = [
  {
    product: { name: "Cream Biscuit", per100g: { kcal: 490, protein: 5.5, carbs: 70, fat: 21, sugar: 34, saturatedFat: 10, sodiumMg: 300 } },
    profile: { goal: "lose", diet: "vegetarian" },
  },
  {
    product: { name: "Cola Soft Drink", liquid: true, per100g: { kcal: 44, protein: 0, carbs: 11, fat: 0, sugar: 11 } },
    profile: { goal: "lose" },
  },
  {
    product: { name: "Instant Masala Noodles", per100g: { kcal: 440, protein: 8.5, carbs: 63, fat: 17, sodiumMg: 950, saturatedFat: 8 } },
    profile: { goal: "lose", diet: "vegetarian" },
  },
  {
    product: { name: "Salted Potato Chips", per100g: { kcal: 540, protein: 6, carbs: 52, fat: 34, saturatedFat: 15, sodiumMg: 600 } },
    profile: { goal: "lose" },
  },
  {
    product: { name: "Packaged Mango Drink", liquid: true, per100g: { kcal: 56, protein: 0, carbs: 14, fat: 0, sugar: 13 } },
    profile: { goal: "lose", conditions: ["prediabetes"] },
  },
];

function cacheKeyFor(request: ProductSwapsRequest): string {
  const verdict = productVerdict(request.product, request.profile);
  const concerns = [...verdict.concerns].sort().join(",");
  const allergies = [...(request.profile.allergies ?? [])].sort().join(",");
  const conditions = [...(request.profile.conditions ?? [])].sort().join(",");
  const fingerprint = [
    normalizeName(request.product.name),
    request.product.liquid ? "1" : "0",
    normalizeName(request.product.ingredientsText ?? ""),
    verdict.level,
    concerns,
    request.profile.goal ?? "",
    request.profile.diet ?? "",
    conditions,
    allergies,
  ].join("|");
  return `product-swaps:v1:${fnv1a32(fingerprint)}`;
}

async function main() {
  const model = args.model ?? (process.env.AI_MODEL || DEFAULT_MODEL);
  if (args["dry-run"] || !args.live) {
    for (const item of COMMON_PRODUCTS) {
      console.log(`${cacheKeyFor(item)} -> ${item.product.name}`);
    }
    console.log(`Dry run complete (${COMMON_PRODUCTS.length} product swap keys). Pass --live with GEMINI_API_KEY + DATABASE_URL to warm.`);
    return;
  }

  const defaultKeysFile = path.join(import.meta.dirname, "..", "..", "keys.env");
  const apiKeys = parseApiKeys({
    cliKeys: args.keys,
    keysFile: args["keys-file"] ?? (existsSync(defaultKeysFile) ? defaultKeysFile : undefined),
  });
  const dbUrl = process.env.DATABASE_URL;
  if (apiKeys.length === 0 || !dbUrl) {
    throw new Error("At least one Gemini API key (server/keys.env, GEMINI_API_KEYS, GEMINI_API_KEY, or --keys/--keys-file) and DATABASE_URL are required with --live");
  }

  const concurrencyPerKey = Math.max(1, Math.min(8, Number(args["concurrency-per-key"]) || 2));
  const rpmPerKey = Math.max(0, Number(args["rpm-per-key"]) || 0);
  const { db, close } = await openDb(dbUrl);
  const cache = createLookupCache(db);
  const clients = apiKeys.map((apiKey) => new GoogleGenAI({ apiKey }));

  try {
    const missing: { item: ProductSwapsRequest; key: string }[] = [];
    for (const item of COMMON_PRODUCTS) {
      const key = cacheKeyFor(item);
      const hit = await cache.get(key, 30 * 24 * 60 * 60 * 1000);
      if (!hit) missing.push({ item, key });
    }
    if (missing.length === 0) {
      console.log("All common product swap keys are already cached.");
      return;
    }

    console.log(
      `Warming ${missing.length} product swap entries across ${apiKeys.length} key(s) [${apiKeys.map((k, i) => maskApiKey(k, i)).join(", ")}]...`,
    );
    let written = 0;
    const summary = await runMultiKeyBatch({
      items: missing,
      keys: apiKeys,
      concurrencyPerKey,
      minIntervalMsPerKey: rpmPerKey > 0 ? Math.ceil(60_000 / rpmPerKey) : 0,
      execute: async ({ item }, { keyIndex }) => {
        const verdict = productVerdict(item.product, item.profile);
        const prompt = productSwapsPrompt(item.product, verdict, item.profile);
        const response = await clients[keyIndex].models.generateContent({
          model,
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          config: {
            temperature: 0,
            responseMimeType: "application/json",
            responseJsonSchema: PRODUCT_SWAPS_SCHEMA,
            httpOptions: { timeout: 60_000 },
          },
        });
        if (!response.text) return null;
        return parseModelJson(response.text) as { swaps?: unknown[] };
      },
      onSuccess: async ({ key }, parsed) => {
        if (Array.isArray(parsed?.swaps) && parsed.swaps.length > 0) {
          await cache.set(key, parsed.swaps.slice(0, 3));
          written++;
        }
      },
      onItemFailed: ({ item }, err, { kind }) => {
        console.error(
          `Failed to warm ${item.product.name} (${kind}):`,
          err instanceof Error ? err.message : String(err),
        );
      },
    });
    console.log(
      `Warmed ${written}/${missing.length} product swap entries` +
        (summary.unprocessed > 0 ? ` (${summary.unprocessed} unprocessed)` : "") +
        ".",
    );
  } finally {
    await close();
  }
}

void main();

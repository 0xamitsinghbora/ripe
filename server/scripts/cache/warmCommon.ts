/**
 * Offline cache-warmer for common packaged product swaps using the Gemini Batch API
 * (50% cheaper than interactive calls) so repeat scans hit `lookup_cache` with $0 live AI cost.
 *
 *   npm --prefix server run cache:warm -- --dry-run
 *   npm --prefix server run cache:warm -- --live
 */
import { parseArgs } from "node:util";
import { GoogleGenAI, JobState } from "@google/genai";
import type { ProductSwapsRequest } from "../../../shared/api";
import { fnv1a32, normalizeName } from "../../../shared/math";
import { DEFAULT_MODEL } from "../../src/ai/model";
import { productSwapsPrompt } from "../../src/ai/prompts";
import { PRODUCT_SWAPS_SCHEMA } from "../../src/ai/schemas";
import parseModelJson from "../../src/ai/parseModelJson";
import { openDb } from "../../src/db/client";
import { productVerdict } from "../../src/nutrition/productVerdict";
import { createLookupCache } from "../../src/services/cache";

const { values: args } = parseArgs({
  options: {
    "dry-run": { type: "boolean", default: false },
    live: { type: "boolean", default: false },
    model: { type: "string" },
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
    console.log(`Dry run complete (${COMMON_PRODUCTS.length} product swap keys). Pass --live with GEMINI_API_KEY + DATABASE_URL to warm via Batch API.`);
    return;
  }

  const apiKey = process.env.GEMINI_API_KEY;
  const dbUrl = process.env.DATABASE_URL;
  if (!apiKey || !dbUrl) throw new Error("GEMINI_API_KEY and DATABASE_URL are required with --live");

  const { db, close } = await openDb(dbUrl);
  const cache = createLookupCache(db);
  const genai = new GoogleGenAI({ apiKey });

  try {
    const missing: { key: string; prompt: string }[] = [];
    for (const item of COMMON_PRODUCTS) {
      const key = cacheKeyFor(item);
      const hit = await cache.get(key, 30 * 24 * 60 * 60 * 1000);
      if (hit) continue;
      const verdict = productVerdict(item.product, item.profile);
      missing.push({ key, prompt: productSwapsPrompt(item.product, verdict, item.profile) });
    }
    if (missing.length === 0) {
      console.log("All common product swap keys are already cached.");
      return;
    }

    const job = await genai.batches.create({
      model,
      src: missing.map((m) => ({
        contents: [{ role: "user", parts: [{ text: m.prompt }] }],
        config: { temperature: 0, responseMimeType: "application/json", responseJsonSchema: PRODUCT_SWAPS_SCHEMA },
      })),
      config: { displayName: "ripe-warm-swaps" },
    });
    if (!job.name) throw new Error("Batch creation returned no job name");

    let current = job;
    while (
      current.state === JobState.JOB_STATE_PENDING ||
      current.state === JobState.JOB_STATE_RUNNING ||
      current.state === JobState.JOB_STATE_QUEUED
    ) {
      await new Promise((r) => setTimeout(r, 5_000));
      current = await genai.batches.get({ name: current.name! });
    }

    const responses = current.dest?.inlinedResponses ?? [];
    let written = 0;
    for (let i = 0; i < Math.min(missing.length, responses.length); i++) {
      const text = responses[i]?.response?.text;
      if (!text) continue;
      const parsed = parseModelJson(text) as { swaps?: unknown[] };
      if (Array.isArray(parsed.swaps) && parsed.swaps.length > 0) {
        await cache.set(missing[i].key, parsed.swaps.slice(0, 3));
        written++;
      }
    }
    console.log(`Warmed ${written}/${missing.length} product swap entries via Gemini Batch API.`);
  } finally {
    await close();
  }
}

void main();

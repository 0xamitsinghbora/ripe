/**
 * Weighed-plate photo eval (ISS-052). Runs the server's own photo pipeline
 * (`foods.analyzePhoto`, the same code `POST /v1/analyze/photo` calls) on
 * every plate photo under `test/fixtures/plates/`, compares with the weighed
 * grams, and prints the error. Results are saved with the model and date in
 * `scripts/eval-photos/results/`, so a prompt or model change has a before
 * and after.
 *
 *   npm run eval:photos
 *   npm run eval:photos -- --model <photo model> --input-price 0.10 --output-price 0.40
 *   npm run eval:photos -- --plates path/to/plates --only dal-chawal-01
 *
 * Prices are per million tokens in USD, from the provider's price page; left
 * out, cost is shown in tokens only. Needs GEMINI_API_KEY (server/.env) and
 * the food data (`npm run food-db:build`). The format of a plate folder is in
 * `test/fixtures/plates/README.md`.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { parseArgs } from "node:util";
import { createGemini, type TokenUsage } from "../../src/ai/gemini";
import { photoModel, type SupportedImageType } from "../../src/ai/model";
import { loadEnv } from "../../src/env";
import loadFoodStore from "../../src/food/fdc/loadStore";
import { loadIndiaStore } from "../../src/food/india/indiaStore";
import type { LookupCache } from "../../src/services/cache";
import { createFoodService } from "../../src/services/foods";
import { readPlate, scorePhoto, summarize, type FoundFood, type Plate, type PhotoScore } from "./score";

const { values: args } = parseArgs({
  options: {
    plates: { type: "string" },
    model: { type: "string" },
    only: { type: "string" },
    "delay-ms": { type: "string" },
    "input-price": { type: "string" },
    "output-price": { type: "string" },
  },
});

const PLATES_DIR = path.resolve(args.plates ?? path.join(import.meta.dirname, "..", "..", "test", "fixtures", "plates"));
const RESULTS_DIR = path.join(import.meta.dirname, "results");
const MEDIA_TYPES: Partial<Record<string, SupportedImageType>> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
};

function loadPlates(): { plate: Plate; dir: string }[] {
  if (!existsSync(PLATES_DIR)) throw new Error(`No plates folder at ${PLATES_DIR}`);
  return readdirSync(PLATES_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(path.join(PLATES_DIR, d.name, "ground-truth.json")))
    .map((d) => {
      const dir = path.join(PLATES_DIR, d.name);
      return { plate: readPlate(JSON.parse(readFileSync(path.join(dir, "ground-truth.json"), "utf8")), dir), dir };
    })
    .filter(({ plate }) => !args.only || plate.id === args.only);
}

const plates = loadPlates();
if (plates.length === 0) {
  console.log(`No plates in ${PLATES_DIR}. See test/fixtures/plates/README.md for the format.`);
  process.exit(0);
}

// The eval signs nobody in, so any secret will do.
const env = loadEnv({ JWT_SECRET: "photo-eval-not-a-secret", ...process.env });
if (!env.GEMINI_API_KEY) throw new Error("GEMINI_API_KEY is not set (server/.env)");
const model = args.model ?? photoModel(env);

let usage: TokenUsage = { inputTokens: 0, outputTokens: 0, thinkingTokens: 0 };
const photoAi = createGemini({
  apiKey: env.GEMINI_API_KEY,
  model,
  thinking: env.AI_PHOTO_THINKING,
  mediaResolution: env.AI_PHOTO_MEDIA_RESOLUTION,
  onUsage: (u) => {
    usage = {
      inputTokens: usage.inputTokens + u.inputTokens,
      outputTokens: usage.outputTokens + u.outputTokens,
      thinkingTokens: usage.thinkingTokens + u.thinkingTokens,
    };
  },
});
// Nothing kept between runs: every photo is a fresh lookup.
const memory = new Map<string, unknown>();
const cache: LookupCache = {
  get: <T>(key: string) => Promise.resolve((memory.get(key) as T | undefined) ?? null),
  set: (key, value) => {
    memory.set(key, value);
    return Promise.resolve();
  },
};
const { store } = await loadFoodStore(env.paths.food);
const india = await loadIndiaStore(env.paths.food);
const foods = createFoodService({ store, india, ai: photoAi, photoAi, scalePortions: env.PHOTO_SCALE_PORTIONS, cache });

const pct = (x: number) => `${(x * 100).toFixed(1)}%`;

type PhotoResult = PhotoScore & { plate: string; photo: string; cuisine: string; ms: number; tokens: TokenUsage; error?: string };
const results: PhotoResult[] = [];
const delayMs = args["delay-ms"] ? Number(args["delay-ms"]) : plates.length > 10 ? 4500 : 0;
let firstPhoto = true;
for (const { plate, dir } of plates) {
  for (const photo of plate.photos) {
    if (!firstPhoto && delayMs > 0) await delay(delayMs);
    firstPhoto = false;
    const mediaType = MEDIA_TYPES[path.extname(photo).toLowerCase()];
    if (!mediaType) throw new Error(`${plate.id}/${photo}: use JPEG, PNG or WebP`);
    const data = new Uint8Array(readFileSync(path.join(dir, photo)));
    const before = usage;
    const started = Date.now();
    let found: FoundFood[] = [];
    let error: string | undefined;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const analysis = await foods.analyzePhoto({ data, mediaType });
        found = analysis.items.map((item) => ({
          name: item.name.en,
          grams: item.grams,
          kcal: (item.macrosPer100g.calories * item.grams) / 100 + (item.oil?.fatG ?? 0) * 9,
        }));
        error = undefined;
        break;
      } catch (e) {
        error = e instanceof Error ? e.message : String(e);
        if (attempt < 2 && /busy|unavailable|503|429/i.test(error)) {
          await delay(15_000 * (attempt + 1));
          continue;
        }
        break;
      }
    }
    const ms = Date.now() - started;
    const tokens = {
      inputTokens: usage.inputTokens - before.inputTokens,
      outputTokens: usage.outputTokens - before.outputTokens,
      thinkingTokens: usage.thinkingTokens - before.thinkingTokens,
    };
    const score = scorePhoto(plate, found);
    results.push({ ...score, plate: plate.id, photo, cuisine: plate.cuisine, ms, tokens, error });
    console.log(
      `${plate.id}/${photo}: grams ${pct(score.gramsError)}, kcal ${pct(score.kcalError)}, ` +
        `${String(score.foods.filter((f) => !f.found).length)} missed, ${String(score.extra.length)} extra, ${String(ms)} ms` +
        (error ? ` (failed: ${error})` : ""),
    );
  }
}

const summary = summarize(results);
const inputPrice = args["input-price"] ? Number(args["input-price"]) : undefined;
const outputPrice = args["output-price"] ? Number(args["output-price"]) : undefined;
const costUsd =
  inputPrice !== undefined && outputPrice !== undefined
    ? (usage.inputTokens * inputPrice + (usage.outputTokens + usage.thinkingTokens) * outputPrice) / 1e6
    : undefined;
const perPhoto = (n: number) => n / results.length;
const cuisines = [...new Set(results.map((r) => r.cuisine))];

console.log(`\nModel ${model}, ${String(plates.length)} plates, ${String(results.length)} photos, ${String(cuisines.length)} cuisines`);
console.log(`Plate grams: mean ${pct(summary.plateGrams.mean)}, median ${pct(summary.plateGrams.median)}`);
console.log(`Plate kcal:  mean ${pct(summary.plateKcal.mean)}, median ${pct(summary.plateKcal.median)}`);
console.log(`Food grams:  mean ${pct(summary.foodGrams.mean)}, median ${pct(summary.foodGrams.median)}`);
console.log(`Food kcal:   mean ${pct(summary.foodKcal.mean)}, median ${pct(summary.foodKcal.median)}`);
console.log(`Missed foods ${pct(summary.missedShare)}, extras ${summary.extrasPerPhoto.toFixed(2)} per photo`);
console.log(
  `Per photo: ${Math.round(perPhoto(results.reduce((n, r) => n + r.ms, 0)))} ms, ` +
    `${Math.round(perPhoto(usage.inputTokens))} in / ${Math.round(perPhoto(usage.outputTokens + usage.thinkingTokens))} out tokens` +
    (costUsd !== undefined ? `, $${perPhoto(costUsd).toFixed(5)}` : " (add --input-price and --output-price for cost)"),
);

mkdirSync(RESULTS_DIR, { recursive: true });
const date = new Date().toISOString().slice(0, 10);
const file = path.join(RESULTS_DIR, `${date}-${model.replace(/[^a-z0-9.-]/gi, "_")}.json`);
writeFileSync(
  file,
  JSON.stringify(
    {
      date: new Date().toISOString(),
      model,
      settings: {
        thinking: env.AI_PHOTO_THINKING ?? null,
        mediaResolution: env.AI_PHOTO_MEDIA_RESOLUTION ?? null,
        scalePortions: env.PHOTO_SCALE_PORTIONS,
      },
      summary,
      usage,
      costUsd: costUsd ?? null,
      photos: results,
    },
    null,
    2,
  ) + "\n",
);
console.log(`Saved ${path.relative(process.cwd(), file)}`);

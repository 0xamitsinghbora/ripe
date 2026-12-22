/**
 * Writes recipes ahead of time for the meals the plan engine makes for Indian
 * users, so most recipe taps need no model call.
 * Output: data/recipes/india-recipes.json, served by
 * src/plans/recipes/recipeLibrary.ts (commit it with the server).
 *
 * Uses a multi-key concurrent Gemini batcher (`generateContent` across every
 * supplied key) so it works on free and paid keys and scales linearly with the
 * number of keys. Each key tracks its own concurrency, cooldown/backoff on 429,
 * daily quota exhaustion, and auth failures, automatically requeuing work onto
 * remaining healthy keys.
 *
 * Meal collection (Phase 1) runs in parallel across worker threads and is cached
 * under data/recipes/pending-meals-*.json so retries start instantly. Progress
 * is saved incrementally every `--save-every` recipes and on Ctrl+C so
 * interruptions never lose work.
 *
 *   npm run recipes:prebuild -- --dry-run                count the meals; write nothing
 *   npm run recipes:prebuild -- --limit 200              write the 200 most common meals
 *   npm run recipes:prebuild -- --keys-file keys.txt     fan out across all keys in file
 *   npm run recipes:prebuild                             write all missing meals
 *
 * Options:
 *   --variants 3             plan variants per profile (regenerate presses) to collect meals from
 *   --limit N                only the N most common meals
 *   --model ID               default: AI_MODEL, else the server's default Gemini model
 *   --keys K1,K2,...         comma-separated Gemini API keys
 *   --keys-file PATH         file with one Gemini API key per line (default: server/keys.env if present)
 *   --concurrency-per-key N  concurrent requests per key (default: 2; alias: --concurrency)
 *   --batch-size N           meals packed per Gemini request, grouped by diet (default: 1; e.g. 5–10 multiplies RPM/RPD throughput)
 *   --rpm-per-key N          optional requests/minute cap per key (default: 0 = uncapped)
 *   --save-every N           incremental flush interval in written recipes (default: 20)
 *
 * Keys are read from `--keys`, `--keys-file` (auto-reads `server/keys.env` if
 * present), `GEMINI_API_KEYS`, `GEMINI_API_KEY_*`, or `GEMINI_API_KEY` (server/.env).
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";
import { Worker } from "node:worker_threads";
import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import { CULINARY_PREFERENCES, type CulinaryPreference, type DietaryPreference } from "../../../shared/plans";
import { DEFAULT_MODEL } from "../../src/ai/model";
import { maskApiKey, parseApiKeys, runMultiKeyBatch, type MultiKeyBatchSummary } from "../../src/ai/multiKeyBatcher";
import parseModelJson from "../../src/ai/parseModelJson";
import { mealRecipeSystemPrompt, mealRecipeUserPrompt } from "../../src/ai/prompts";
import { RECIPE_SCHEMA } from "../../src/ai/schemas";
import { DEFAULT_RECIPE_KITCHEN, type RecipeDiet } from "../../src/plans/recipes/recipeKey";
import { RECIPE_LIBRARY_FILE, type RecipeLibraryFile } from "../../src/plans/recipes/recipeLibrary";
import { normalizeRecipeReply, type CachedRecipe } from "../../src/plans/recipes/scaleRecipe";
import type { CollectedMeal, CollectJob } from "./collectWorker";

const { values: args } = parseArgs({
  options: {
    "dry-run": { type: "boolean", default: false },
    live: { type: "boolean", default: false },
    variants: { type: "string", default: "3" },
    cuisines: { type: "string", default: "indian" },
    limit: { type: "string" },
    model: { type: "string" },
    keys: { type: "string" },
    "keys-file": { type: "string" },
    concurrency: { type: "string" },
    "concurrency-per-key": { type: "string" },
    "batch-size": { type: "string", default: "1" },
    "rpm-per-key": { type: "string", default: "0" },
    "save-every": { type: "string", default: "20" },
  },
});

const OUT_DIR = path.join(import.meta.dirname, "..", "..", "data", "recipes");
const OUT_FILE = path.join(OUT_DIR, RECIPE_LIBRARY_FILE);
const model = args.model ?? (process.env.AI_MODEL || DEFAULT_MODEL);
const limit = args.limit ? Number(args.limit) : Infinity;
const concurrencyPerKey = Math.max(
  1,
  Math.min(8, Number(args["concurrency-per-key"] ?? args.concurrency ?? 2) || 2),
);
const batchSize = Math.max(1, Math.min(20, Number(args["batch-size"]) || 1));
const rpmPerKey = Math.max(0, Number(args["rpm-per-key"]) || 0);
const minIntervalMsPerKey = rpmPerKey > 0 ? Math.ceil(60_000 / rpmPerKey) : 0;
const SAVE_EVERY = Math.max(1, Math.min(500, Number(args["save-every"]) || 20));

// --- Collect the meals --------------------------------------------------------

const DIETS: DietaryPreference[] = ["none", "vegetarian", "eggetarian", "vegan", "jain"];
const GOALS = ["lose", "maintain", "gain"] as const;
const BUDGETS = ["budget", "moderate", "premium"];
const CALORIES = [1400, 1800, 2200, 2600, 3200];

type Meal = CollectedMeal;

const CUISINE_ARG = args.cuisines
  .split(",")
  .map((s) => s.trim())
  .filter((s): s is CulinaryPreference => (CULINARY_PREFERENCES as readonly string[]).includes(s));
const SELECTED_CUISINES: CulinaryPreference[] = CUISINE_ARG.length > 0 ? CUISINE_ARG : ["indian"];

const MEAL_CACHE_FILE = path.join(
  OUT_DIR,
  `pending-meals-${SELECTED_CUISINES.join("_")}-v${Number(args.variants)}.json`,
);
const WORKER_URL = new URL("./collectWorker.ts", import.meta.url);

function buildCollectJobs(): CollectJob[] {
  const variants = Number(args.variants);
  const jobs: CollectJob[] = [];
  for (const cuisine of SELECTED_CUISINES)
    for (const diet of DIETS)
      for (const goal of GOALS)
        for (const mealsPerDay of [3, 4, 5])
          for (const monthlyBudget of BUDGETS)
            for (const targetCalories of CALORIES)
              for (let variant = 0; variant < variants; variant++) {
                jobs.push({ cuisine, diet, goal, mealsPerDay, monthlyBudget, targetCalories, variant });
              }
  return jobs;
}

function runWorkerChunk(jobs: CollectJob[]): Promise<Meal[]> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(WORKER_URL, { workerData: jobs, execArgv: process.execArgv });
    worker.once("message", (msg: Meal[]) => {
      resolve(msg);
    });
    worker.once("error", reject);
    worker.once("exit", (code) => {
      if (code !== 0) reject(new Error(`collectWorker exited with code ${code}`));
    });
  });
}

async function collectMeals(): Promise<Meal[]> {
  if (existsSync(MEAL_CACHE_FILE)) {
    const cached = JSON.parse(readFileSync(MEAL_CACHE_FILE, "utf8")) as Meal[];
    console.log(`  loaded ${cached.length} cached meals from ${path.basename(MEAL_CACHE_FILE)}`);
    return cached;
  }

  const jobs = buildCollectJobs();
  const workerCount = Math.max(1, Math.min(10, os.availableParallelism() - 2, jobs.length));
  const chunkSize = Math.ceil(jobs.length / (workerCount * 4));
  const chunks: CollectJob[][] = [];
  for (let i = 0; i < jobs.length; i += chunkSize) {
    chunks.push(jobs.slice(i, i + chunkSize));
  }
  console.log(`  collecting ${jobs.length} plan jobs across ${workerCount} workers (${chunks.length} chunks)...`);

  const merged = new Map<string, Meal>();
  let next = 0;
  let done = 0;
  const runNext = async () => {
    while (next < chunks.length) {
      const idx = next++;
      const partial = await runWorkerChunk(chunks[idx]);
      for (const m of partial) {
        const known = merged.get(m.key);
        if (known) known.seen += m.seen;
        else merged.set(m.key, { ...m });
      }
      done++;
      if (done % 4 === 0 || done === chunks.length) {
        console.log(`  collected ${done}/${chunks.length} chunks (${merged.size} unique meals so far)`);
      }
    }
  };
  await Promise.all(Array.from({ length: workerCount }, () => runNext()));

  const result = [...merged.values()].sort((a, b) => b.seen - a.seen || (a.key < b.key ? -1 : 1));
  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(`${MEAL_CACHE_FILE}.tmp`, JSON.stringify(result));
  renameSync(`${MEAL_CACHE_FILE}.tmp`, MEAL_CACHE_FILE);
  return result;
}

// --- The library file ---------------------------------------------------------

function readLibrary(): RecipeLibraryFile {
  if (!existsSync(OUT_FILE)) return { formatVersion: 1, builtAt: "", model, recipes: {} };
  return JSON.parse(readFileSync(OUT_FILE, "utf8")) as RecipeLibraryFile;
}

/** One entry per line, keys sorted, so a rebuild diffs cleanly. */
function writeLibrary(library: RecipeLibraryFile) {
  mkdirSync(OUT_DIR, { recursive: true });
  const block = (entries: Record<string, unknown>) =>
    Object.keys(entries)
      .sort()
      .map((k) => `    ${JSON.stringify(k)}: ${JSON.stringify(entries[k])}`)
      .join(",\n");
  const text = `{
  "formatVersion": 1,
  "builtAt": ${JSON.stringify(new Date().toISOString())},
  "model": ${JSON.stringify(model)},
  "recipes": {
${block(library.recipes)}
  }
}
`;
  writeFileSync(`${OUT_FILE}.tmp`, text);
  renameSync(`${OUT_FILE}.tmp`, OUT_FILE);
}

// --- Asking the model -----------------------------------------------------------

function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "0s";
  const rounded = Math.round(seconds);
  const h = Math.floor(rounded / 3600);
  const m = Math.floor((rounded % 3600) / 60);
  const s = rounded % 60;
  if (h > 0) return `${h}h ${String(m).padStart(2, "0")}m`;
  if (m > 0) return `${m}m ${String(s).padStart(2, "0")}s`;
  return `${s}s`;
}

const BATCH_RECIPE_SCHEMA = {
  type: "object",
  properties: {
    recipes: {
      type: "array",
      items: {
        ...RECIPE_SCHEMA,
        properties: {
          id: { type: "integer" },
          ...(RECIPE_SCHEMA.properties as Record<string, unknown>),
        },
        required: ["id", ...((RECIPE_SCHEMA.required as readonly string[] | undefined) ?? [])],
      },
    },
  },
  required: ["recipes"],
};

function batchRecipeSystemPrompt(): string {
  return `${mealRecipeSystemPrompt()}

BATCH MODE:
You will be given multiple numbered meals (ID 1, ID 2, ...). Write a complete, independent recipe for EVERY meal listed.
- Return ONLY a JSON object of shape: { "recipes": [ { "id": 1, "prepMinutes": ..., "cookMinutes": ..., "ingredients": [...], "steps": [...], "tips": [...] }, ... ] }.
- Each entry's "id" must match the meal number it belongs to, and each ingredient's "food" is the 1-based food number within THAT meal only.
- Do not skip, merge, or shorten any meal's recipe.`;
}

function batchRecipeUserPrompt(batch: readonly Meal[]): string {
  const blocks = batch.map((m, i) => {
    const body = mealRecipeUserPrompt({
      name: m.name,
      mealType: m.mealType,
      foods: m.foods,
      diet: m.diet,
      kitchen: DEFAULT_RECIPE_KITCHEN,
      allergies: [],
    });
    return `=== MEAL ID ${i + 1} ===\n${body}`;
  });
  return `Write ${batch.length} recipes, one for each meal below:\n\n${blocks.join("\n\n")}`;
}

/** Groups meals by diet (so strict diet rules never mix) while preserving popularity order. */
function chunkMealsByDiet(meals: readonly Meal[], size: number): Meal[][] {
  if (size <= 1) return meals.map((m) => [m]);
  const buckets = new Map<RecipeDiet, Meal[]>();
  const batches: Meal[][] = [];
  for (const meal of meals) {
    let bucket = buckets.get(meal.diet);
    if (!bucket) {
      bucket = [];
      buckets.set(meal.diet, bucket);
    }
    bucket.push(meal);
    if (bucket.length >= size) {
      batches.push(bucket);
      buckets.set(meal.diet, []);
    }
  }
  for (const bucket of buckets.values()) {
    if (bucket.length > 0) batches.push(bucket);
  }
  return batches;
}

async function runMultiKeyRecipes(
  missing: Meal[],
  library: RecipeLibraryFile,
  apiKeys: string[],
): Promise<{ written: number; summary: MultiKeyBatchSummary }> {
  const clients = apiKeys.map((apiKey) => new GoogleGenAI({ apiKey }));
  const abortController = new AbortController();
  const activeKeyStates = new Set<number>(apiKeys.map((_, idx) => idx));
  const batches = chunkMealsByDiet(missing, batchSize);
  const totalMeals = missing.length;
  let written = 0;
  let invalid = 0;
  let unsaved = 0;
  let processedMeals = 0;
  let nextFlushAt = SAVE_EVERY;

  const flush = () => {
    if (unsaved === 0) return;
    writeLibrary(library);
    unsaved = 0;
  };

  const onSignal = () => {
    if (!abortController.signal.aborted) {
      console.log("\n  interrupt received — finishing in-flight requests and saving progress...");
      abortController.abort();
    }
  };
  process.once("SIGINT", onSignal);
  process.once("SIGTERM", onSignal);

  try {
    const summary = await runMultiKeyBatch({
      items: batches,
      keys: apiKeys,
      concurrencyPerKey,
      minIntervalMsPerKey,
      signal: abortController.signal,
      execute: async (batch, { keyIndex }) => {
        if (batch.length === 1) {
          const m = batch[0];
          const userPrompt = mealRecipeUserPrompt({
            name: m.name,
            mealType: m.mealType,
            foods: m.foods,
            diet: m.diet,
            kitchen: DEFAULT_RECIPE_KITCHEN,
            allergies: [],
          });
          const response = await clients[keyIndex].models.generateContent({
            model,
            contents: [{ role: "user", parts: [{ text: userPrompt }] }],
            config: {
              systemInstruction: mealRecipeSystemPrompt(),
              temperature: 0,
              responseMimeType: "application/json",
              responseJsonSchema: RECIPE_SCHEMA,
              maxOutputTokens: 8000,
              thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
              httpOptions: { timeout: 90_000 },
            },
          });
          const text = response.text;
          if (!text) {
            const reason = response.candidates?.at(0)?.finishReason ?? "no_text";
            return [{ meal: m, recipe: null, reason: `empty (${reason})` }];
          }
          try {
            const parsed = parseModelJson(text);
            const recipe = normalizeRecipeReply(parsed, m.foods.length);
            return [recipe ? { meal: m, recipe } : { meal: m, recipe: null, reason: "no_steps" }];
          } catch (err) {
            return [{ meal: m, recipe: null, reason: `bad_json (${err instanceof Error ? err.message : String(err)})` }];
          }
        }

        const response = await clients[keyIndex].models.generateContent({
          model,
          contents: [{ role: "user", parts: [{ text: batchRecipeUserPrompt(batch) }] }],
          config: {
            systemInstruction: batchRecipeSystemPrompt(),
            temperature: 0,
            responseMimeType: "application/json",
            responseJsonSchema: BATCH_RECIPE_SCHEMA,
            maxOutputTokens: Math.min(65_536, batch.length * 2_000),
            thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
            httpOptions: { timeout: 120_000 },
          },
        });
        const text = response.text;
        if (!text) {
          const reason = response.candidates?.at(0)?.finishReason ?? "no_text";
          return batch.map((meal) => ({ meal, recipe: null, reason: `empty (${reason})` }));
        }
        let entries: unknown[];
        try {
          const parsed = parseModelJson(text) as { recipes?: unknown };
          entries = Array.isArray(parsed.recipes) ? parsed.recipes : [];
        } catch (err) {
          const reason = `bad_json (${err instanceof Error ? err.message : String(err)})`;
          return batch.map((meal) => ({ meal, recipe: null, reason }));
        }
        const byId = new Map<number, unknown>();
        for (const entry of entries) {
          if (entry && typeof entry === "object" && "id" in entry) {
            const id = Number((entry as { id?: unknown }).id);
            if (Number.isInteger(id) && id >= 1 && id <= batch.length && !byId.has(id)) {
              byId.set(id, entry);
            }
          }
        }
        return batch.map((meal, i) => {
          const raw = byId.get(i + 1) ?? (entries.length === batch.length ? entries[i] : undefined);
          if (!raw) return { meal, recipe: null, reason: `missing_id_${i + 1}` };
          const recipe = normalizeRecipeReply(raw, meal.foods.length);
          return recipe ? { meal, recipe } : { meal, recipe: null, reason: "no_steps" };
        });
      },
      onSuccess: (_batch, outcomes, { elapsedMs }) => {
        for (const outcome of outcomes) {
          processedMeals++;
          if (!outcome.recipe) {
            invalid++;
            process.stdout.write("x");
            console.error(`\n  invalid reply: ${outcome.meal.key}: ${outcome.reason}`);
            continue;
          }
          library.recipes[outcome.meal.key] = { foods: outcome.meal.foods, recipe: outcome.recipe } satisfies CachedRecipe;
          written++;
          unsaved++;
          process.stdout.write(".");
        }
        if (written >= nextFlushAt || unsaved >= SAVE_EVERY) {
          flush();
          nextFlushAt = written + SAVE_EVERY;
          const rate = elapsedMs > 0 ? processedMeals / (elapsedMs / 1000) : 0;
          const eta = rate > 0 ? (totalMeals - processedMeals) / rate : Infinity;
          process.stdout.write(
            ` [${written}/${totalMeals} | ${rate.toFixed(1)}/s | ${activeKeyStates.size}/${apiKeys.length} keys | ETA ${formatDuration(eta)}]`,
          );
        }
      },
      onItemFailed: (batch, error, { kind, attempts }) => {
        console.error(
          `\n  failed (${kind}, ${attempts}x, ${batch.length} meal(s)): ${batch[0]?.key}: ${error instanceof Error ? error.message : String(error)}`,
        );
      },
      onKeyCooldown: ({ keyLabel, cooldownMs, consecutive }) => {
        console.error(
          `\n  ${keyLabel} rate-limited (#${consecutive}); cooling down ${(cooldownMs / 1000).toFixed(1)}s`,
        );
      },
      onKeyStatusChange: ({ keyIndex, keyLabel, state, reason }) => {
        if (state !== "active") activeKeyStates.delete(keyIndex);
        console.error(`\n  ${keyLabel} marked ${state}: ${reason}`);
      },
    });
    flush();
    process.stdout.write("\n");
    if (invalid > 0) console.log(`  ${invalid} empty or invalid recipe replies`);
    if (summary.failed > 0) console.log(`  ${summary.failed} request failures`);
    return { written, summary };
  } finally {
    process.removeListener("SIGINT", onSignal);
    process.removeListener("SIGTERM", onSignal);
    flush();
  }
}

function printKeySummary(summary: MultiKeyBatchSummary) {
  console.log("  Key summary:");
  for (const k of summary.keys) {
    const rateNote = k.rateLimits > 0 ? `, ${k.rateLimits} 429s` : "";
    const errNote = k.state !== "active" && k.lastError ? ` (${k.lastError.slice(0, 80)})` : "";
    console.log(
      `    ${k.keyLabel} [${k.state.padEnd(9)}] ${String(k.succeeded).padStart(5)} ok, ${String(k.failed).padStart(3)} fail${rateNote}${errNote}`,
    );
  }
}

// --- Run ------------------------------------------------------------------------

const started = Date.now();
const meals = (await collectMeals()).slice(0, limit);
const library = readLibrary();
const missing = meals.filter((m) => !(m.key in library.recipes));
const byDiet = new Map<RecipeDiet, number>();
for (const m of meals) byDiet.set(m.diet, (byDiet.get(m.diet) ?? 0) + 1);
console.log(
  `${meals.length} distinct meals in ${((Date.now() - started) / 1000).toFixed(1)} s (${[...byDiet]
    .map(([d, n]) => `${d} ${n}`)
    .join(", ")}); ${missing.length} without a recipe yet`,
);

if (args["dry-run"]) {
  console.log(`Would write ${missing.length} recipes. Most common:`);
  for (const m of meals.slice(0, 15)) {
    console.log(`  ${String(m.seen).padStart(5)}x  [${m.diet}] ${m.foods.map((f) => f.name).join(" + ")}`);
  }
  process.exit(0);
}
const DEFAULT_KEYS_FILE = path.join(import.meta.dirname, "..", "..", "keys.env");
const apiKeys = parseApiKeys({
  cliKeys: args.keys,
  keysFile: args["keys-file"] ?? (existsSync(DEFAULT_KEYS_FILE) ? DEFAULT_KEYS_FILE : undefined),
});
if (apiKeys.length === 0) {
  throw new Error("No Gemini API keys found. Add one key per line to server/keys.env, or set GEMINI_API_KEYS / GEMINI_API_KEY.");
}

if (missing.length > 0) {
  const keyLabels = apiKeys.map((k, i) => maskApiKey(k, i)).join(", ");
  const totalSlots = apiKeys.length * concurrencyPerKey;
  const rpmNote = rpmPerKey > 0 ? `, ${rpmPerKey} RPM/key` : "";
  const batchNote = batchSize > 1 ? `, batch=${batchSize}/req` : "";
  console.log(
    `Writing ${missing.length} recipes with ${model} across ${apiKeys.length} key(s) [${keyLabels}] (${concurrencyPerKey}/key = ${totalSlots} parallel${rpmNote}${batchNote})...`,
  );
  const { written, summary } = await runMultiKeyRecipes(missing, library, apiKeys);
  printKeySummary(summary);
  const note = summary.aborted
    ? " (aborted cleanly — progress saved, re-run to resume)"
    : summary.allKeysInvalid
      ? " (all keys rejected — check API keys)"
      : summary.stoppedOnQuota
        ? ` (stopped on quota with ${summary.unprocessed} left — add more keys or re-run later to resume)`
        : summary.unprocessed > 0
          ? ` (${summary.unprocessed} unprocessed)`
          : "";
  console.log(`  ${written} recipes written in ${formatDuration(summary.elapsedMs / 1000)}${note}`);
}

console.log(`Done: ${Object.keys(library.recipes).length} recipes in ${path.relative(process.cwd(), OUT_FILE)}`);

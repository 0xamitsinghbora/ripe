/**
 * Writes recipes ahead of time for the meals the plan engine makes for Indian
 * users, so most recipe taps need no model call.
 * Output: data/recipes/india-recipes.json, served by
 * src/plans/recipes/recipeLibrary.ts (commit it with the server).
 *
 * Uses standard real-time Gemini `generateContent` calls (works on free keys).
 * Meal collection runs in parallel across worker threads and is cached under
 * data/recipes/pending-meals-*.json so retries start instantly. Progress is
 * saved incrementally every SAVE_EVERY recipes so interruptions never lose work.
 *
 *   npm run recipes:prebuild -- --dry-run      count the meals; write nothing
 *   npm run recipes:prebuild -- --limit 200    write the 200 most common meals
 *   npm run recipes:prebuild                   write all missing meals
 *
 * Options:
 *   --variants 3      plan variants per profile (regenerate presses) to collect meals from
 *   --limit N         only the N most common meals
 *   --model ID        default: AI_MODEL, else the server's default Gemini model
 *   --concurrency N   concurrent requests (default: 4)
 *
 * Needs GEMINI_API_KEY (server/.env).
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";
import { Worker } from "node:worker_threads";
import { CULINARY_PREFERENCES, type CulinaryPreference, type DietaryPreference } from "../../../shared/plans";
import { createGemini } from "../../src/ai/gemini";
import { DEFAULT_MODEL } from "../../src/ai/model";
import { mealRecipePrompt } from "../../src/ai/prompts";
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
    concurrency: { type: "string", default: "4" },
  },
});

const OUT_DIR = path.join(import.meta.dirname, "..", "..", "data", "recipes");
const OUT_FILE = path.join(OUT_DIR, RECIPE_LIBRARY_FILE);
const model = args.model ?? (process.env.AI_MODEL || DEFAULT_MODEL);
const limit = args.limit ? Number(args.limit) : Infinity;
const concurrency = Math.max(1, Math.min(8, Number(args.concurrency) || 4));
const SAVE_EVERY = 20;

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

function isQuotaError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error);
  return /\b429\b|RESOURCE_EXHAUSTED|quota|rate limit/i.test(msg);
}

async function runLive(missing: Meal[], library: RecipeLibraryFile): Promise<{ written: number; stoppedOnQuota: boolean }> {
  const ai = createGemini({ apiKey: process.env.GEMINI_API_KEY, model });
  let next = 0;
  let written = 0;
  let failed = 0;
  let unsaved = 0;
  let consecutiveQuota = 0;
  let stop = false;

  const flush = () => {
    if (unsaved === 0) return;
    writeLibrary(library);
    unsaved = 0;
  };

  const worker = async () => {
    while (!stop && next < missing.length) {
      const m = missing[next++];
      const prompt = mealRecipePrompt({
        name: m.name,
        mealType: m.mealType,
        foods: m.foods,
        diet: m.diet,
        kitchen: DEFAULT_RECIPE_KITCHEN,
        allergies: [],
      });
      try {
        const reply = await ai.json(prompt, { timeoutMs: 90_000 });
        consecutiveQuota = 0;
        const recipe = normalizeRecipeReply(reply, m.foods.length);
        if (!recipe) {
          failed++;
          process.stdout.write("x");
          continue;
        }
        library.recipes[m.key] = { foods: m.foods, recipe } satisfies CachedRecipe;
        written++;
        unsaved++;
        process.stdout.write(".");
        if (unsaved >= SAVE_EVERY) {
          flush();
          process.stdout.write(` [${written}/${missing.length}]`);
        }
      } catch (error) {
        if (isQuotaError(error)) {
          consecutiveQuota++;
          console.error(`\n  rate/quota limit hit (${consecutiveQuota}): ${error instanceof Error ? error.message : String(error)}`);
          if (consecutiveQuota >= 3) {
            stop = true;
            break;
          }
          await new Promise((r) => setTimeout(r, 10_000));
        } else {
          failed++;
          console.error(`\n  failed: ${m.key}: ${error instanceof Error ? error.message : String(error)}`);
        }
      }
    }
  };

  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  flush();
  process.stdout.write("\n");
  if (failed > 0) console.log(`  ${failed} failed or invalid reply`);
  return { written, stoppedOnQuota: stop };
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
if (!process.env.GEMINI_API_KEY) throw new Error("GEMINI_API_KEY is not set (server/.env)");

if (missing.length > 0) {
  console.log(`Writing ${missing.length} recipes with ${model} (concurrency: ${concurrency})...`);
  const { written, stoppedOnQuota } = await runLive(missing, library);
  console.log(
    `  ${written} recipes written${stoppedOnQuota ? " (stopped cleanly on rate/quota limit — re-run later to resume)" : ""}`,
  );
}

console.log(`Done: ${Object.keys(library.recipes).length} recipes in ${path.relative(process.cwd(), OUT_FILE)}`);

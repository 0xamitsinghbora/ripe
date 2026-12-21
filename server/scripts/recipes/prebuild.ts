/**
 * Writes recipes ahead of time for the meals the plan engine makes for Indian
 * users, so most recipe taps need no model call.
 * Output: data/recipes/india-recipes.json, served by
 * src/plans/recipes/recipeLibrary.ts (commit it with the server).
 *
 *   npm run recipes:prebuild -- --dry-run           count the meals; write nothing
 *   npm run recipes:prebuild                         write what's missing with the Gemini Batch API (half price, can take hours)
 *   npm run recipes:prebuild -- --live --limit 20    write the 20 most common with ordinary calls (a quick test)
 *
 * Options:
 *   --variants 3      plan variants per profile (regenerate presses) to collect meals from
 *   --limit N         only the N most common meals
 *   --model ID        default: AI_MODEL, else the server's default Gemini model
 *
 * Resumable: recipes already in the file are skipped, and a
 * batch still running is picked up from data/recipes/pending-*.json on the
 * next run. Needs GEMINI_API_KEY (server/.env).
 */
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";
import { Worker } from "node:worker_threads";
import { GoogleGenAI, JobState, type BatchJob, type InlinedResponse } from "@google/genai";
import { CULINARY_PREFERENCES, type CulinaryPreference, type DietaryPreference } from "../../../shared/plans";
import { createGemini } from "../../src/ai/gemini";
import { DEFAULT_MODEL } from "../../src/ai/model";
import parseModelJson from "../../src/ai/parseModelJson";
import { mealRecipePrompt } from "../../src/ai/prompts";
import {
  DEFAULT_RECIPE_KITCHEN,
  type RecipeDiet,
} from "../../src/plans/recipes/recipeKey";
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
  },
});

const OUT_DIR = path.join(import.meta.dirname, "..", "..", "data", "recipes");
const OUT_FILE = path.join(OUT_DIR, RECIPE_LIBRARY_FILE);
const model = args.model ?? (process.env.AI_MODEL || DEFAULT_MODEL);
const limit = args.limit ? Number(args.limit) : Infinity;

// --- Collect the meals --------------------------------------------------------

/** India-only diets. */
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

type Job = { key: string; prompt: string };

/** Replies by job key, with ordinary calls, four at a time. Failures are logged and left out. */
async function runLive(jobs: Job[]): Promise<Map<string, unknown>> {
  const ai = createGemini({ apiKey: process.env.GEMINI_API_KEY, model });
  const replies = new Map<string, unknown>();
  let next = 0;
  const worker = async () => {
    while (next < jobs.length) {
      const job = jobs[next++];
      try {
        replies.set(job.key, await ai.json(job.prompt, { timeoutMs: 90_000 }));
        process.stdout.write(".");
      } catch (error) {
        console.error(`\n  failed: ${job.key}: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  process.stdout.write("\n");
  return replies;
}

const BATCH_SIZE = 500;
const DONE_STATES = new Set<JobState | undefined>([
  JobState.JOB_STATE_SUCCEEDED,
  JobState.JOB_STATE_FAILED,
  JobState.JOB_STATE_CANCELLED,
  JobState.JOB_STATE_EXPIRED,
  JobState.JOB_STATE_PARTIALLY_SUCCEEDED,
]);

type Pending = { model: string; jobs: { name: string; keys: string[] }[] };

const replyText = (r: InlinedResponse) =>
  r.response?.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";

/**
 * Replies by job key, through the Gemini Batch API. The job names are saved
 * before waiting, so an interrupted run picks the same jobs up again.
 */
async function runBatch(phase: string, jobs: Job[]): Promise<Map<string, unknown>> {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  const pendingFile = path.join(OUT_DIR, `pending-${phase}.json`);
  let pending: Pending;
  if (existsSync(pendingFile)) {
    pending = JSON.parse(readFileSync(pendingFile, "utf8")) as Pending;
    console.log(`  resuming ${pending.jobs.length} batch job(s) from ${path.basename(pendingFile)}`);
  } else {
    pending = { model, jobs: [] };
    for (let i = 0; i < jobs.length; i += BATCH_SIZE) {
      const chunk = jobs.slice(i, i + BATCH_SIZE);
      const job = await ai.batches.create({
        model,
        src: chunk.map((j) => ({
          contents: [{ role: "user", parts: [{ text: j.prompt }] }],
          config: { responseMimeType: "application/json", maxOutputTokens: 8000 },
          metadata: { key: j.key },
        })),
        config: { displayName: `ripe-${phase}-${i / BATCH_SIZE + 1}` },
      });
      pending.jobs.push({ name: job.name!, keys: chunk.map((j) => j.key) });
      mkdirSync(OUT_DIR, { recursive: true });
      writeFileSync(pendingFile, JSON.stringify(pending, null, 2));
      console.log(`  created ${job.name!} (${chunk.length} requests)`);
    }
  }

  const finished = new Map<string, BatchJob>();
  for (;;) {
    for (const { name } of pending.jobs) {
      if (finished.has(name)) continue;
      const job = await ai.batches.get({ name });
      if (DONE_STATES.has(job.state)) finished.set(name, job);
    }
    if (finished.size === pending.jobs.length) break;
    console.log(`  ${new Date().toLocaleTimeString()}: ${finished.size}/${pending.jobs.length} batch job(s) done; checking again in 60 s`);
    await new Promise((resolve) => setTimeout(resolve, 60_000));
  }

  const replies = new Map<string, unknown>();
  for (const { name, keys } of pending.jobs) {
    const job = finished.get(name)!;
    if (job.state !== JobState.JOB_STATE_SUCCEEDED && job.state !== JobState.JOB_STATE_PARTIALLY_SUCCEEDED) {
      console.error(`  ${name} ended ${String(job.state)}: ${job.error?.message ?? ""}`);
      continue;
    }
    (job.dest?.inlinedResponses ?? []).forEach((r, i) => {
      const key = r.metadata?.key ?? keys[i];
      if (!key || r.error) return;
      try {
        replies.set(key, parseModelJson(replyText(r)));
      } catch {
        console.error(`  unreadable reply for ${key}`);
      }
    });
  }
  rmSync(pendingFile);
  return replies;
}

const ask = (phase: string, jobs: Job[]) => (args.live ? runLive(jobs) : runBatch(phase, jobs));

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
    .join(", ")}); ${missing.length} without a recipe yet`
);

if (args["dry-run"]) {
  console.log(`Would write ${missing.length} recipes. Most common:`);
  for (const m of meals.slice(0, 15)) console.log(`  ${String(m.seen).padStart(5)}x  [${m.diet}] ${m.foods.map((f) => f.name).join(" + ")}`);
  process.exit(0);
}
if (!process.env.GEMINI_API_KEY) throw new Error("GEMINI_API_KEY is not set (server/.env)");

if (missing.length > 0) {
  console.log(`Writing ${missing.length} recipes with ${model} (${args.live ? "live" : "batch"})...`);
  const replies = await ask(
    "recipes",
    missing.map((m) => ({
      key: m.key,
      prompt: mealRecipePrompt({ name: m.name, mealType: m.mealType, foods: m.foods, diet: m.diet, kitchen: DEFAULT_RECIPE_KITCHEN, allergies: [] }),
    }))
  );
  let written = 0;
  for (const m of missing) {
    const recipe = replies.has(m.key) ? normalizeRecipeReply(replies.get(m.key), m.foods.length) : null;
    if (!recipe) continue;
    library.recipes[m.key] = { foods: m.foods, recipe } satisfies CachedRecipe;
    written++;
  }
  writeLibrary(library);
  console.log(`  ${written} recipes written (${missing.length - written} failed; run again to retry them)`);
}

console.log(`Done: ${Object.keys(library.recipes).length} recipes in ${path.relative(process.cwd(), OUT_FILE)}`);

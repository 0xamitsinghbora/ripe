import path from "node:path";
import { createGemini } from "./ai/gemini";
import { DEFAULT_MODEL, photoModel, type Ai } from "./ai/model";
import { createApp } from "./app";
import { openDb } from "./db/client";
import type { loadEnv } from "./env";
import loadFoodStore from "./food/fdc/loadStore";
import { loadIndiaStore } from "./food/india/indiaStore";
import { loadRecipeLibrary, RECIPE_LIBRARY_FILE } from "./plans/recipes/recipeLibrary";
import { createLookupCache } from "./services/cache";
import { createFoodService } from "./services/foods";
import { createPhotoStore } from "./services/photos";
import type { FetchRecipePage } from "./services/recipes";

type Env = ReturnType<typeof loadEnv>;

/**
 * Loads the data and builds the API app. `models` replaces Gemini (the e2e
 * server passes scripted ones); left out, the models come from the env.
 * `outbound` replaces network reads that don't go through global fetch.
 */
export async function createServer(
  env: Env,
  models?: { ai: Ai; photoAi: Ai; label: string },
  outbound?: { fetchRecipePage?: FetchRecipePage },
) {
  const { db, close } = await openDb({ databaseUrl: env.DATABASE_URL, pgliteDir: env.paths.pglite });
  const { store } = await loadFoodStore(env.paths.food);
  const india = await loadIndiaStore(env.paths.food);
  const recipeLibrary = await loadRecipeLibrary(path.join(env.paths.recipes, RECIPE_LIBRARY_FILE));

  const aiModel = env.AI_MODEL ?? DEFAULT_MODEL;
  // Meal photos may use a stronger model than text.
  const aiPhotoModel = photoModel(env);
  const ai = models?.ai ?? createGemini({ apiKey: env.GEMINI_API_KEY, model: aiModel });
  const photoAi =
    models?.photoAi ??
    createGemini({
      apiKey: env.GEMINI_API_KEY,
      model: aiPhotoModel,
      thinking: env.AI_PHOTO_THINKING,
      mediaResolution: env.AI_PHOTO_MEDIA_RESOLUTION,
    });

  const cache = createLookupCache(db);
  const app = createApp({
    db,
    ai,
    minAppVersion: env.MIN_APP_VERSION,
    trustedProxy: env.TRUSTED_PROXY,
    foods: createFoodService({ store, india, ai, photoAi, scalePortions: env.PHOTO_SCALE_PORTIONS, cache }),
    cache,
    recipeLibrary,
    photos: createPhotoStore({ db, directory: env.PHOTO_STORAGE === "disk" ? env.paths.photos : undefined }),
    logRequests: env.NODE_ENV !== "test",
    fetchRecipePage: outbound?.fetchRecipePage,
  });

  const modelLabel = models?.label ?? `gemini/${aiModel}, photos gemini/${aiPhotoModel}`;
  const summary = `${env.DATABASE_URL ? "postgres" : "pglite"}, ${store.foodCount} FDC + ${india.size} Indian foods, ${recipeLibrary.size} prebuilt recipes, model ${modelLabel}`;
  return { app, close, summary };
}

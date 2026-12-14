import path from "node:path";
import { serve } from "@hono/node-server";
import { createGemini } from "./ai/gemini";
import { DEFAULT_MODEL, photoModel } from "./ai/model";
import { createApp } from "./app";
import { openDb } from "./db/client";
import { loadEnv } from "./env";
import loadFoodStore from "./food/fdc/loadStore";
import { loadIndiaStore } from "./food/india/indiaStore";
import { loadRecipeLibrary, RECIPE_LIBRARY_FILE } from "./plans/recipes/recipeLibrary";
import { createLookupCache } from "./services/cache";
import { createFoodService } from "./services/foods";
import { createPhotoStore } from "./services/photos";

const env = loadEnv();

const { db, close } = await openDb({ databaseUrl: env.DATABASE_URL, pgliteDir: env.paths.pglite });
const { store } = await loadFoodStore(env.paths.food);
const india = await loadIndiaStore(env.paths.food);
const recipeLibrary = await loadRecipeLibrary(path.join(env.paths.recipes, RECIPE_LIBRARY_FILE));
const aiModel = env.AI_MODEL ?? DEFAULT_MODEL;
const ai = createGemini({ apiKey: env.GEMINI_API_KEY, model: aiModel });
// Meal photos may use a stronger model than text.
const aiPhotoModel = photoModel(env);
const photoAi = createGemini({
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
  foods: createFoodService({ store, india, ai, photoAi, scalePortions: env.PHOTO_SCALE_PORTIONS, cache }),
  cache,
  recipeLibrary,
  photos: createPhotoStore({ db, directory: env.PHOTO_STORAGE === "disk" ? env.paths.photos : undefined }),
  logRequests: env.NODE_ENV !== "test",
});

const server = serve({ fetch: app.fetch, port: env.PORT, hostname: "0.0.0.0" }, (info) => {
  console.log(
    `[server] Ripe API on http://localhost:${info.port} (${env.DATABASE_URL ? "postgres" : "pglite"}, ${store.foodCount} FDC + ${india.size} Indian foods, ${recipeLibrary.size} prebuilt recipes, model gemini/${aiModel}, photos gemini/${aiPhotoModel})`
  );
});

async function shutdown() {
  server.close();
  await close();
  process.exit(0);
}
process.on("SIGINT", () => void shutdown());
process.on("SIGTERM", () => void shutdown());

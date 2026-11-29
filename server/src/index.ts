import { serve } from "@hono/node-server";
import { createClaude } from "./ai/claude";
import { createGemini } from "./ai/gemini";
import { createApp } from "./app";
import { createMailer } from "./auth/email";
import { openDb } from "./db/client";
import { loadEnv } from "./env";
import loadFoodStore from "./food/fdc/loadStore";
import { createAccountService } from "./services/accounts";
import { createLookupCache } from "./services/cache";
import { createFoodService } from "./services/foods";
import { createPhotoStore } from "./services/photos";
import { createSyncService } from "./services/sync";

const env = loadEnv();

const { db, close } = await openDb({ databaseUrl: env.DATABASE_URL, pgliteDir: env.paths.pglite });
const { store } = await loadFoodStore(env.paths.food);
const DEFAULT_MODEL = { gemini: "gemini-3.5-flash-lite", claude: "claude-opus-5-5" } as const;
const aiModel = env.AI_MODEL ?? DEFAULT_MODEL[env.AI_PROVIDER];
const ai =
  env.AI_PROVIDER === "claude"
    ? createClaude({ apiKey: env.ANTHROPIC_API_KEY, model: aiModel, effort: env.AI_EFFORT })
    : createGemini({ apiKey: env.GEMINI_API_KEY, model: aiModel });

const app = createApp({
  db,
  ai,
  jwtSecret: env.JWT_SECRET,
  accounts: createAccountService({
    db,
    jwtSecret: env.JWT_SECRET,
    mailer: createMailer({ resendApiKey: env.RESEND_API_KEY, from: env.EMAIL_FROM }),
  }),
  foods: createFoodService({ store, ai, cache: createLookupCache(db) }),
  photos: createPhotoStore({ db, directory: env.paths.photos }),
  sync: createSyncService(db),
  logRequests: env.NODE_ENV !== "test",
});

const server = serve({ fetch: app.fetch, port: env.PORT, hostname: "0.0.0.0" }, (info) => {
  console.log(
    `[server] Ripe API on http://localhost:${info.port} (${env.DATABASE_URL ? "postgres" : "pglite"}, ${store.foodCount} foods, model ${env.AI_PROVIDER}/${aiModel})`
  );
});

async function shutdown() {
  server.close();
  await close();
  process.exit(0);
}
process.on("SIGINT", () => void shutdown());
process.on("SIGTERM", () => void shutdown());

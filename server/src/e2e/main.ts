import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { serve } from "@hono/node-server";
import { createServer } from "../createServer";
import { createFreshDatabase, dropDatabase } from "../db/ephemeral";
import { loadEnv } from "../env";
import { createScriptedAi } from "./scriptedAi";
import { blockedRecipePage, installE2eFetch } from "./stubFetch";

/**
 * The API for e2e runs (`npm run e2e`): the real routes and food data, with a
 * scripted model, stubbed Open Food Facts, a throwaway PostgreSQL database
 * (`ripe_e2e`) and no outbound network. Needs no AI secrets. Sign-in codes are
 * printed here instead of emailed.
 */
installE2eFetch();
const adminBaseUrl = process.env.DATABASE_URL || "postgres://ripe:ripe@localhost:5432/ripe";
const E2E_DB_NAME = "ripe_e2e";
const e2eDatabaseUrl = await createFreshDatabase(adminBaseUrl, E2E_DB_NAME);

const base = loadEnv({ ...process.env, NODE_ENV: "test", DATABASE_URL: e2eDatabaseUrl, GEMINI_API_KEY: "", RESEND_API_KEY: "" });
const env = {
  ...base,
  paths: { ...base.paths, photos: mkdtempSync(path.join(tmpdir(), "ripe-e2e-photos-")) },
};
const ai = createScriptedAi();
const { app, close, summary } = await createServer(
  env,
  { ai, photoAi: ai, label: "scripted (e2e)" },
  { fetchRecipePage: blockedRecipePage },
);

const server = serve({ fetch: app.fetch, port: env.PORT, hostname: "0.0.0.0" }, (info) => {
  console.log(`[server] Ripe e2e API on http://localhost:${info.port} (${summary})`);
});

async function shutdown() {
  server.close();
  await close();
  try {
    await dropDatabase(adminBaseUrl, E2E_DB_NAME);
  } catch {
    // Ignore cleanup errors during shutdown.
  }
  process.exit(0);
}
process.on("SIGINT", () => void shutdown());
process.on("SIGTERM", () => void shutdown());

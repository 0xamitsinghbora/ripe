import { serve } from "@hono/node-server";
import { createServer } from "./createServer";
import { loadEnv } from "./env";

const env = loadEnv();
const { app, close, summary } = await createServer(env);

const server = serve({ fetch: app.fetch, port: env.PORT, hostname: "0.0.0.0" }, (info) => {
  console.log(`[server] Ripe API on http://localhost:${info.port} (${summary})`);
});

async function shutdown() {
  server.close();
  await close();
  process.exit(0);
}
process.on("SIGINT", () => void shutdown());
process.on("SIGTERM", () => void shutdown());

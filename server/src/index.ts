import cluster from "node:cluster";
import os from "node:os";
import { serve } from "@hono/node-server";
import { createServer } from "./createServer";
import { loadEnv } from "./env";

function resolveWorkerCount(): number {
  const raw = process.env.WEB_CONCURRENCY?.trim();
  if (!raw) return 1;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed <= 1) return 1;
  return Math.min(parsed, Math.max(1, os.availableParallelism()));
}

async function startWorker() {
  const env = loadEnv();
  const { app, close, summary } = await createServer(env);

  const server = serve({ fetch: app.fetch, port: env.PORT, hostname: "0.0.0.0" }, (info) => {
    const tag = cluster.isWorker ? `worker ${process.pid}` : "single";
    console.log(`[server] Ripe API (${tag}) on http://localhost:${info.port} (${summary})`);
  });

  async function shutdown() {
    await new Promise<void>((resolve) => {
      server.close(() => { resolve(); });
    });
    await close();
    process.exit(0);
  }
  process.on("SIGINT", () => void shutdown());
  process.on("SIGTERM", () => void shutdown());
}

const workerCount = resolveWorkerCount();
if (workerCount > 1 && cluster.isPrimary) {
  console.log(`[server] Starting Ripe API cluster with ${workerCount} workers`);
  let shuttingDown = false;
  for (let i = 0; i < workerCount; i++) {
    cluster.fork();
  }
  cluster.on("exit", (worker, code, signal) => {
    if (shuttingDown) return;
    console.warn(`[server] Worker ${worker.process.pid} exited (code=${code}, signal=${signal}); respawning`);
    cluster.fork();
  });
  const stopAll = () => {
    shuttingDown = true;
    for (const id of Object.keys(cluster.workers ?? {})) {
      cluster.workers?.[id]?.process.kill("SIGTERM");
    }
  };
  process.on("SIGINT", stopAll);
  process.on("SIGTERM", stopAll);
} else {
  await startWorker();
}

/**
 * Repeatable lunchtime-rush load test (zero external dependencies).
 *
 * Fires 50-100 concurrent virtual users against a running Ripe API server
 * mixing fast non-AI endpoints (`/health`, `/v1/foods/barcode/...`, `/v1/sync/state`,
 * `/v1/plans/meal` or `/v1/skin/analyze/ingredients`) so non-AI p95 < 150 ms
 * and error rate under contention can be verified.
 *
 * Usage:
 *   npm --prefix server run load:rush -- --url http://localhost:8000 --concurrency 80 --requests 400
 *   Optional: --token <bearer-token> to include authenticated /v1/sync/state & /v1/me reads.
 */

import { performance } from "node:perf_hooks";

export type LoadScenarioResult = {
  endpoint: string;
  count: number;
  errors: number;
  statusCounts: Record<number, number>;
  p50Ms: number;
  p95Ms: number;
  p99Ms: number;
  maxMs: number;
};

export function percentile(sorted: readonly number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Math.round(sorted[idx] * 100) / 100;
}

export function summarizeLatencies(
  endpoint: string,
  samples: readonly { ms: number; status: number; ok: boolean }[],
): LoadScenarioResult {
  const sorted = samples.map((s) => s.ms).sort((a, b) => a - b);
  const statusCounts: Record<number, number> = {};
  let errors = 0;
  for (const s of samples) {
    statusCounts[s.status] = (statusCounts[s.status] ?? 0) + 1;
    if (!s.ok) errors += 1;
  }
  return {
    endpoint,
    count: samples.length,
    errors,
    statusCounts,
    p50Ms: percentile(sorted, 50),
    p95Ms: percentile(sorted, 95),
    p99Ms: percentile(sorted, 99),
    maxMs: sorted.length > 0 ? Math.round(sorted[sorted.length - 1] * 100) / 100 : 0,
  };
}

export function parseArgs(argv: readonly string[]) {
  const get = (flag: string) => {
    const i = argv.indexOf(flag);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const baseUrl = (get("--url") ?? process.env.RIPE_API_URL ?? "http://localhost:8000").replace(/\/+$/, "");
  const concurrency = Math.max(1, Math.min(500, Number(get("--concurrency") ?? "60") || 60));
  const totalRequests = Math.max(concurrency, Number(get("--requests") ?? "300") || 300);
  const p95BudgetMs = Math.max(1, Number(get("--p95-budget-ms") ?? "150") || 150);
  const token = get("--token") ?? process.env.LOAD_TEST_TOKEN;
  return { baseUrl, concurrency, totalRequests, p95BudgetMs, token };
}

type Target = {
  name: string;
  weight: number;
  method: "GET" | "POST";
  path: string;
  body?: unknown;
  needsAuth?: boolean;
};

const TARGETS: readonly Target[] = [
  { name: "GET /health", weight: 3, method: "GET", path: "/health" },
  { name: "GET /v1/auth/providers", weight: 2, method: "GET", path: "/v1/auth/providers" },
  { name: "GET /v1/foods/barcode/8901234500017", weight: 2, method: "GET", path: "/v1/foods/barcode/8901234500017" },
  { name: "GET /v1/me", weight: 2, method: "GET", path: "/v1/me", needsAuth: true },
  { name: "GET /v1/sync/state", weight: 2, method: "GET", path: "/v1/sync/state", needsAuth: true },
  {
    name: "POST /v1/skin/analyze/ingredients",
    weight: 1,
    method: "POST",
    path: "/v1/skin/analyze/ingredients",
    body: { rawText: "Aqua, Glycerin, Niacinamide, Panthenol" },
    needsAuth: true,
  },
];

function buildWeightedTargets(hasToken: boolean): Target[] {
  const pool: Target[] = [];
  for (const target of TARGETS) {
    if (target.needsAuth && !hasToken) continue;
    for (let i = 0; i < target.weight; i++) pool.push(target);
  }
  return pool;
}

async function run() {
  const opts = parseArgs(process.argv.slice(2));
  const pool = buildWeightedTargets(Boolean(opts.token));
  const buckets = new Map<string, { ms: number; status: number; ok: boolean }[]>();
  const allSamples: { ms: number; status: number; ok: boolean }[] = [];

  console.log(
    `[lunchtime-rush] target=${opts.baseUrl} concurrency=${opts.concurrency} requests=${opts.totalRequests} auth=${opts.token ? "yes" : "no"} p95_budget=${opts.p95BudgetMs}ms`,
  );

  let issued = 0;
  const startedAt = performance.now();

  const worker = async () => {
    for (let idx = issued++; idx < opts.totalRequests; idx = issued++) {
      const target = pool[idx % pool.length];
      const headers: Record<string, string> = {};
      if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
      if (target.body !== undefined) headers["Content-Type"] = "application/json";

      const t0 = performance.now();
      let status = 0;
      let ok = false;
      try {
        const res = await fetch(`${opts.baseUrl}${target.path}`, {
          method: target.method,
          headers,
          body: target.body !== undefined ? JSON.stringify(target.body) : undefined,
        });
        await res.arrayBuffer();
        status = res.status;
        ok = status >= 200 && status < 500;
      } catch {
        status = 0;
        ok = false;
      }
      const sample = { ms: performance.now() - t0, status, ok };
      allSamples.push(sample);
      const list = buckets.get(target.name) ?? [];
      list.push(sample);
      buckets.set(target.name, list);
    }
  };

  await Promise.all(Array.from({ length: opts.concurrency }, () => worker()));
  const elapsedSec = (performance.now() - startedAt) / 1000;
  const overall = summarizeLatencies("ALL NON-AI", allSamples);

  console.log(`[lunchtime-rush] completed ${opts.totalRequests} reqs in ${elapsedSec.toFixed(2)}s (${(opts.totalRequests / Math.max(0.001, elapsedSec)).toFixed(1)} rps)`);
  for (const [name, list] of buckets) {
    const r = summarizeLatencies(name, list);
    console.log(
      `  ${r.endpoint.padEnd(36)} n=${String(r.count).padStart(4)} err=${String(r.errors).padStart(3)} p50=${r.p50Ms.toFixed(1)}ms p95=${r.p95Ms.toFixed(1)}ms p99=${r.p99Ms.toFixed(1)}ms max=${r.maxMs.toFixed(1)}ms`,
    );
  }
  console.log(
    `  ${overall.endpoint.padEnd(36)} n=${String(overall.count).padStart(4)} err=${String(overall.errors).padStart(3)} p50=${overall.p50Ms.toFixed(1)}ms p95=${overall.p95Ms.toFixed(1)}ms p99=${overall.p99Ms.toFixed(1)}ms max=${overall.maxMs.toFixed(1)}ms`,
  );

  // Recommend PgBouncer when concurrency approaches typical Postgres pool defaults.
  if (opts.concurrency >= 50) {
    console.log(
      "[lunchtime-rush] PgBouncer note: for >=50 concurrent API workers/requests, run `docker compose --profile scale up -d pgbouncer` and keep DATABASE_POOL_MAX <= 20 per Node worker.",
    );
  }

  const failedBudget = overall.errors > 0 || overall.p95Ms > opts.p95BudgetMs;
  if (failedBudget) {
    console.error(
      `[lunchtime-rush] FAILED SLA: errors=${overall.errors} p95=${overall.p95Ms}ms (budget=${opts.p95BudgetMs}ms)`,
    );
    process.exitCode = 1;
  } else {
    console.log(`[lunchtime-rush] PASSED SLA (p95=${overall.p95Ms}ms <= ${opts.p95BudgetMs}ms, 0 5xx/network errors)`);
  }
}

const isMain = process.argv[1]?.replaceAll("\\", "/").endsWith("lunchtimeRush.ts");
if (isMain) {
  void run();
}

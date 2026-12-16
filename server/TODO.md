# server/ TODO

Work to take the API from "works on one box" to production-grade. Ordered by
priority inside each section. Each item names the file(s) it touches.

Legend: **P0** = fix before real users · **P1** = before scaling / paid launch · **P2** = quality of life

---

## 1. Security

- [x] **P0 — Harden the recipe URL import against SSRF** — done on `fix/recipe-url-ssrf` (`src/net/publicFetch.ts`) (`src/services/recipes.ts` → `assertSafeHttpUrl`, `fetchPublicRecipeSnippet`)
  - The check only matches the hostname string. It misses `169.254.169.254` (cloud metadata), `0.0.0.0`,
    `127.x` other than `.1`, IPv6 private/link-local (`fc00::/7`, `fe80::/10`, `::ffff:127.0.0.1`),
    decimal/octal IPs (`http://2130706433`), and DNS names that resolve to private IPs.
  - `fetch` follows redirects by default, so a public URL can redirect to an internal one.
  - Fix: resolve DNS first and check every resolved address against private ranges; use `redirect: "manual"`
    and re-validate each hop (max 3); pin the connection to the checked IP.
  - Cap the response body (stream and stop at ~1 MB) instead of `res.text()` on an unbounded page; check `content-type` is HTML.
  - Add tests for each bypass above.
- [x] **P0 — Don't trust `X-Forwarded-For` blindly** — done on `fix/client-ip` (`src/clientIp.ts`, `TRUSTED_PROXY`)
  - Any client can send its own `X-Forwarded-For`/`CF-Connecting-IP` and get a fresh rate-limit bucket per request.
  - Add a `TRUSTED_PROXY` env (`none` | `cloudflare` | hop count) and only read the header the deployment actually sets;
    otherwise use the socket address (`getConnInfo` from `@hono/node-server/conninfo`).
- [x] **P0 — Rate-limit `/v1/recipes/rate`** — done on `fix/recipe-rate-limit` (20/day per address + one rating per address per recipe; per-install dedupe when install ids exist, §3)
- [ ] **P1 — Photo access** (`GET /v1/photos/:id`)
  - Any UUID holder can fetch any meal photo. Fine while ids stay secret, but add an install-scoped token
    (or signed, expiring URLs) once install ids exist.
  - Sniff magic bytes on upload instead of trusting the multipart `type`.
  - Strip EXIF (GPS!) before storing.
- [ ] **P1 — Body limits on every JSON route.** Only the photo route has `bodyLimit`. Add a global default (e.g. 64 KB) with overrides.
- [ ] **P1 — Security headers / CORS policy.** Add `hono/secure-headers`; decide explicitly on CORS (likely: none, mobile only).
- [ ] **P2 — Prompt-injection review.** Imported page text and user notes go straight into prompts
  (`src/ai/prompts.ts`). Keep them in clearly delimited data blocks and never let model output pick URLs or tools.

## 2. Database & schema

- [ ] **P0 — Fix the Docker build.** `Dockerfile` does `COPY server/drizzle ./drizzle`, but there is no `server/drizzle/`
  folder. The image fails to build.
- [ ] **P0 — Pick one migration story and make the docs agree.**
  - `README.md` says `npm run db:generate` + drizzle-kit migrations applied on startup; `AGENTS.md` says `ensureSchema`
    creates tables; the code does the latter, and drizzle-kit isn't installed.
  - The schema is also written twice (Drizzle tables *and* raw `CREATE TABLE` SQL in `src/db/schema.ts`), so they can drift.
  - Recommended: add `drizzle-kit`, generate migrations into `server/drizzle/`, run `migrate()` on boot, delete
    `SCHEMA_STATEMENTS`. `CREATE TABLE IF NOT EXISTS` can never add a column to an existing table.
- [ ] **P1 — Retention and cleanup jobs**
  - `lookup_cache` grows forever (reads check age, nothing deletes). Add a periodic `DELETE ... WHERE created_at < now() - ttl`.
  - Photos: define retention (e.g. 90 days), delete rows + disk files together. Orphaned disk files today if the DB insert fails.
  - `meal_corrections`, `food_reports`, `food_requests`: decide how long to keep them.
- [ ] **P1 — Pool & timeouts for Postgres** (`src/db/client.ts`): make `max` configurable, set `idle_timeout`,
  `connect_timeout`, and a `statement_timeout`.
- [ ] **P2 — Indexes** once queries grow: `food_reports(food_source, food_id)`, `meal_corrections(photo_id)`.

## 3. Scaling & running more than one instance

- [ ] **P1 — Shared rate limiter** (`src/rateLimit.ts`). It's in-memory, so limits multiply by instance count and reset on deploy.
  Move to Postgres (`rate_limits(key, window_start, count)` with an upsert) or Redis. Consider a sliding window or token bucket.
- [ ] **P1 — Anonymous install ids.** The app has no accounts; send a random install id header so limits, ratings and
  photo access can be per install instead of per IP (mobile carriers share IPs behind CGNAT — the IP limit hurts real users).
- [ ] **P1 — Photo storage for multiple instances.** `PHOTO_STORAGE=disk` only works on one box. Add an S3-compatible
  (R2/S3/GCS) backend in `src/services/photos.ts`; keep `disk` for dev.
- [ ] **P1 — Global AI budget.** Per-IP limits don't cap the total Gemini bill. Add a daily spend/token ceiling that flips
  AI routes to `503 ai_unavailable` (the app already handles it) and alerts.
- [ ] **P2 — Request coalescing.** Two identical uncached recipe/barcode lookups at once both hit the model / OFF. Dedupe in-flight promises by cache key.

## 4. Observability

- [ ] **P1 — Structured JSON logs** with a request id (`hono/request-id`) instead of `console.log` + `hono/logger`.
  Log route, status, latency, model used, tokens, cache hit/miss. Never log photo bytes or full personal context.
- [ ] **P1 — Error tracking** (Sentry or similar) in `errorHandler` (`src/http.ts`) and for unhandled rejections in `src/index.ts`.
- [ ] **P1 — Metrics**: request count/latency per route, AI calls/latency/failures/tokens per model, cache hit rate,
  rate-limit rejections. A `/metrics` endpoint (Prometheus) or push to the host's metrics.
- [ ] **P2 — Split health checks**: `/health/live` (process up) vs `/health/ready` (DB + food store loaded). Right now `/health`
  does both.
- [ ] **P2 — Accuracy dashboard** from `meal_corrections` (how often users correct photo results, by model). The data is
  already being collected; nothing reads it.

## 5. Reliability

- [ ] **P1 — Graceful shutdown** (`src/index.ts`): stop accepting, wait for in-flight requests (with a ~10 s cap), then close the DB.
  Today `server.close()` isn't awaited and `process.exit(0)` runs right after `close()`.
- [ ] **P1 — Retries with backoff** for Gemini 429/5xx and Open Food Facts (`src/ai/gemini.ts`, `src/food/off/openFoodFacts.ts`).
  Only one schema-fallback retry exists. Respect `Retry-After`.
- [ ] **P1 — Circuit breaker** for Gemini: after N failures, skip the model for a short window and use the rules/fallback path
  immediately instead of waiting 45 s per request (recipe timeouts are 45 s).
- [ ] **P2 — Request timeout middleware** (`hono/timeout`) so no route can hang a connection indefinitely.
- [ ] **P2 — Startup time.** Food store + India store + recipe library load on boot; measure and lazy-load or mmap if it
  slows deploys / health checks.

## 6. Code structure

Files over the ~400-line rule in `AGENTS.md`:

- [ ] **P1 — Split `src/app.ts` (~940 lines)** into route modules: `routes/analyze.ts`, `routes/foods.ts`, `routes/plans.ts`,
  `routes/recipes.ts`, `routes/workout.ts`, `routes/coach.ts`, `routes/photos.ts`. Move zod request schemas next to their
  routes, and `normalizeModelVoiceWorkout` into `src/workout/`.
- [ ] **P1 — Split `src/services/foods.ts` (~990 lines)** into photo analysis, text analysis, corrections, and catalog lookup.
- [ ] **P1 — Split `src/services/recipes.ts` (~880 lines)**: plan recipes, craving/import, ratings, URL fetching
  (the URL fetcher becomes its own small, well-tested module — see §1).
- [ ] **P2 — `src/ai/prompts.ts` (~620 lines)** and **`src/food/catalog/foodCatalog.ts` (~700 lines)**: split per feature.
- [ ] **P2 — Validate model output with zod** everywhere instead of hand-written `typeof` checks
  (e.g. `normalizeModelVoiceWorkout`). The JSON schemas in `src/ai/schemas.ts` could be derived from the zod schemas.

## 7. Testing & CI

- [ ] **P1 — Run server tests in CI** on every PR (they exist — `npm test` — but confirm the workflow runs them, not only `npm ci` for e2e).
- [ ] **P1 — Security tests** for SSRF bypasses, spoofed `X-Forwarded-For`, oversized bodies, bad image bytes.
- [ ] **P1 — Test against real Postgres** in CI too (service container), not only PGlite, at least for migrations.
- [ ] **P2 — Speed up the suite** (~2 min): share one loaded food store across test files, run files in parallel
  (`--test-concurrency`).
- [ ] **P2 — Contract test** that every route's response matches the types in `shared/api.ts` (zod schemas in `shared/` for responses).
- [ ] **P2 — Load test** the AI routes and `/v1/plans/meal` (k6 / autocannon) to know per-instance capacity.

## 8. Deployment

- [ ] **P1 — Compile for production** instead of `npx tsx src/index.ts` in the Dockerfile: build with `tsc`/esbuild to JS,
  run `node dist/index.js`. Faster boot, less memory, no dev tooling at runtime (`tsx` is currently a prod dependency).
- [ ] **P1 — Smaller, safer image**: multi-stage build, run as non-root (`USER node`), add `HEALTHCHECK`, `.dockerignore`.
- [ ] **P1 — Document every env var** in `.env.example`: `MIN_APP_VERSION` and `NODE_ENV` are read in `src/env.ts` but missing there.
- [ ] **P2 — API versioning policy.** Routes are `/v1/...`; write down when a change needs `/v2` and how long old app
  builds are supported (ties into `MIN_APP_VERSION`).
- [ ] **P2 — OpenAPI spec** generated from the zod schemas (`@hono/zod-openapi`) so the API is browsable.

## 9. Product / features (later)

- [ ] Optional accounts / sync, building on install ids (§3).
- [ ] Admin view (or scripts) for `food_requests` and `food_reports` so reports turn into food DB fixes.
- [ ] Feed confirmed corrections from `meal_corrections` back into portion priors / synonyms.
- [ ] Cache photo analyses by perceptual hash so re-uploads of the same photo don't cost a model call.

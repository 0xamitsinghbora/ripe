# Ripe API server

The backend for the Ripe app: meal recognition, food
lookups and plan generation. TypeScript on Node ([Hono](https://hono.dev)),
Postgres via [Drizzle](https://orm.drizzle.team).

## Run it locally

```bash
docker compose up -d      # start PostgreSQL in Docker
cd server
npm install
cp .env.example .env      # DATABASE_URL points at Docker PostgreSQL
npm run dev               # http://localhost:8000
```

`DATABASE_URL` is required in development and production (PostgreSQL via Docker locally).
Run `npm run db:migrate` to apply pending Drizzle migrations (or set `RUN_MIGRATIONS_ON_BOOT=true` for single-instance local boots).

Tables are defined once, in `src/db/schema.ts`. After changing it, run
`npm run db:generate`: drizzle-kit writes a migration into `drizzle/`.

Photo recognition and plan meal recipes use
Google Gemini (`gemini-3.5-flash-lite` by default; `AI_MODEL` overrides it).
Meal photos use `AI_PHOTO_MODEL` when set (with optional `AI_PHOTO_THINKING`
and `AI_PHOTO_MEDIA_RESOLUTION`), so photos can run on a stronger model than text.
It has a free tier that needs no billing: create a key at
<https://aistudio.google.com/apikey> and put it in `.env` as `GEMINI_API_KEY`.
The free tier has per-minute and per-day limits, and Google may use free-tier
prompts and photos to improve its products. Turn on billing for the key before
launch if either matters.

Without a key, the server still answers. Typed meals, corrections and barcodes
resolve from the food database, and plans come from the rules engines.
Photo analysis and recipes not yet in the cache return `503 ai_unavailable`.

Meal and workout plans never use the model.
The rules engines (`../shared/planning/`, also run by the app when the server can't be reached) are deterministic: the same request and
`variant` always give the same plan. `npx tsx
scripts/planReport.ts` runs the test matrix and prints how close plans come to
their targets.

The Android emulator reaches the server through `adb reverse tcp:8000 tcp:8000`.
For a real phone, expose the port over a tunnel and set `RIPE_API_URL`
before building or starting the app.

## Commands

| Command                 | What it does                                                                  |
| ----------------------- | ----------------------------------------------------------------------------- |
| `npm run dev`           | Start with reload on change                                                   |
| `npm start`             | Start once                                                                    |
| `npm test`              | Integration tests: PostgreSQL (disposable per-process DB), the real food DB, a fake model |
| `npm run e2e`           | Start the API for app e2e runs: scripted model, stubbed Open Food Facts, disposable `ripe_e2e` PostgreSQL DB, no outbound network or AI secrets (`src/e2e/`) |
| `npm run tsc`           | Type-check the server, its scripts and `../shared`                            |
| `npm run food-db:build` | Rebuild `data/food/` from USDA FDC releases (see `scripts/food-db/README.md`) |
| `npm run recipes:prebuild` | Write recipes for the engine's Indian meals ahead of time into `data/recipes/` (`-- --dry-run` to count) |

## Layout

```
src/
  index.ts        boot: env, database, food DB, model, HTTP
  app.ts          every route, request validation, IP rate limits
  db/             Drizzle schema and connection (migrations in ../drizzle/)
  services/       foods (analysis + lookups), photos, cache, recipes
  ai/             Gemini client, prompts, schemas, tolerant JSON parsing
  food/           FDC database, ranking, text parsing, food catalog, Open Food Facts
  plans/          meal-plan and workout-plan routes' wrappers (the engines are in ../shared/planning/),
                  and plan meal recipes (recipes/: cache keys, scaling, prebuilt library)
test/             HTTP-level and engine tests; golden/ holds plan snapshots
../shared/        types and pure nutrition maths shared with the app
```

## API

Authentication uses Better Auth (`src/auth/`, `src/routes/authAndSync.ts`); set `AUTH_REQUIRED=true` in production. AI routes are protected by Valkey-backed rate limits and per-tier quotas.
Errors always look like `{ "error": { "code", "message" } }`. The request and
response types live in [`shared/api.ts`](../shared/api.ts).

| Method       | Path                      | Purpose                                                            |
| ------------ | ------------------------- | ------------------------------------------------------------------ |
| GET          | `/health`                 | Database health check and optional `minAppVersion`                 |
| POST         | `/v1/analyze/photo`       | Multipart `photo`: store it, recognize it, return meal items       |
| POST         | `/v1/analyze/text`        | "2 eggs and toast" to meal items                                   |
| POST         | `/v1/analyze/correct`     | Apply "it's tofu, not chicken" to existing items                   |
| POST         | `/v1/analyze/label`       | Re-resolve the meal as one of its alternatives                     |
| GET          | `/v1/foods/barcode/:code` | Open Food Facts product (cached for every user)                    |
| POST         | `/v1/plans/meal`          | Generate a meal plan (2 to 5 meals a day; `fast: "fasting"` for fasting) |
| POST         | `/v1/plans/meal/swap`     | Other meals for one slot of a plan: same diet, about the same kcal |
| POST         | `/v1/plans/meal/recipe`   | How to cook a plan meal for the user's kitchen and language        |
| POST         | `/v1/plans/workout`       | Generate a workout plan                                            |
| GET          | `/v1/photos/:id`          | A stored meal photo                                                |

## Production

- Set `DATABASE_URL` (Postgres 14+) and `GEMINI_API_KEY`.
- Model calls count against the provider's quota or bill. The per-IP limit is 30
  model-backed requests an hour (`aiLimit` in `src/app.ts`). Recipes come from
  the prebuilt library or the shared cache when they can, so only a recipe (or
  translation) not written yet counts.
- Build from the repo root: `docker build -f server/Dockerfile -t ripe-server .`
  Mount a volume at `/app/server/data/photos` for meal photos, or set
  `PHOTO_STORAGE=db` to keep them in Postgres.
- Set `TRUSTED_PROXY` to match what sits in front of the server (see
  `.env.example`). Behind a load balancer the default `none` sees every user as
  the balancer's IP, so all of them share one rate-limit bucket.
- Rate limiting is Valkey-backed (`VALKEY_URL`) across replicas, with an in-memory fallback for single-instance local development.

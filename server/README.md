# Ripe API server

The backend for the Ripe app: accounts, data sync, meal recognition, food
lookups and plan generation. TypeScript on Node ([Hono](https://hono.dev)),
Postgres via [Drizzle](https://orm.drizzle.team). See
[docs/adr/0001-backend-server.md](../docs/adr/0001-backend-server.md) for why
it is shaped this way.

## Run it locally

```bash
cd server
npm install
cp .env.example .env      # defaults work for development
npm run dev               # http://localhost:8000
```

Nothing else is required. Without `DATABASE_URL`, the server uses embedded
PGlite (real Postgres compiled to WASM) and stores it in `data/pglite/`.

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

Meal and workout plans never use the model (`docs/adr/0005-deterministic-plans.md`).
The rules engines (`../shared/planning/`, also run by the app when the server can't be reached) are deterministic: the same request and
`variant` always give the same plan. `npx tsx
scripts/planReport.ts` runs the test matrix and prints how close plans come to
their targets.

The Android emulator reaches the server through `adb reverse tcp:8000 tcp:8000`
(done by `scripts/runners/run-emulator.bat`). For a real phone, expose it with
`npm run dev:tunnel` at the repo root and build the app with
`RIPE_API_URL=https://<tunnel-host>`.

Sign-in codes are printed to the server log unless `RESEND_API_KEY` is set.

## Commands

| Command                 | What it does                                                                  |
| ----------------------- | ----------------------------------------------------------------------------- |
| `npm run dev`           | Start with reload on change                                                   |
| `npm start`             | Start once                                                                    |
| `npm test`              | Integration tests: in-memory PGlite, the real food DB, a fake model           |
| `npm run tsc`           | Type-check the server, its scripts and `../shared`                            |
| `npm run food-db:build` | Rebuild `data/food/` from USDA FDC releases (see `scripts/food-db/README.md`) |
| `npm run recipes:prebuild` | Write recipes for the engine's Indian meals ahead of time into `data/recipes/` (`-- --dry-run` to count) |

## Layout

```
src/
  index.ts        boot: env, database, food DB, model, HTTP
  app.ts          every route, request validation, auth middleware
  auth/           JWT access tokens, rotating refresh tokens, email codes
  db/             schema, hand-written migrations (applied at startup)
  services/       accounts, sync, foods (analysis + lookups), photos, cache
  ai/             Gemini client, prompts, schemas, tolerant JSON parsing
  food/           FDC database, ranking, text parsing, food catalog, Open Food Facts
  plans/          meal-plan and workout-plan routes' wrappers (the engines are in ../shared/planning/),
                  and plan meal recipes (recipes/: cache keys, scaling, prebuilt library)
test/             HTTP-level and engine tests; golden/ holds plan snapshots
../shared/        types and pure nutrition maths shared with the app
```

## API

Everything except `/health` and the `auth` routes needs `Authorization: Bearer <accessToken>`.
Errors always look like `{ "error": { "code", "message" } }`. The request and
response types live in [`shared/api.ts`](../shared/api.ts).

| Method       | Path                      | Purpose                                                            |
| ------------ | ------------------------- | ------------------------------------------------------------------ |
| POST         | `/v1/auth/guest`          | Create a guest account and return its tokens                       |
| POST         | `/v1/auth/refresh`        | Rotate the refresh token (reusing an old one signs out everywhere) |
| POST         | `/v1/auth/logout`         | Revoke a refresh token                                             |
| POST         | `/v1/auth/email/start`    | Email a 6-digit sign-in code                                       |
| POST         | `/v1/auth/email/verify`   | Link the email to the current guest, or switch to its account      |
| GET / DELETE | `/v1/me`                  | Read the account, or permanently delete it                         |
| POST         | `/v1/sync/push`           | Store record changes (last write wins per record)                  |
| GET          | `/v1/sync/pull?cursor=`   | Changes since the cursor, oldest first                             |
| POST         | `/v1/analyze/photo`       | Multipart `photo`: store it, recognize it, return meal items       |
| POST         | `/v1/analyze/text`        | "2 eggs and toast" to meal items                                   |
| POST         | `/v1/analyze/correct`     | Apply "it's tofu, not chicken" to existing items                   |
| POST         | `/v1/analyze/label`       | Re-resolve the meal as one of its alternatives                     |
| GET          | `/v1/foods/barcode/:code` | Open Food Facts product (cached for every user)                    |
| POST         | `/v1/plans/meal`          | Generate a meal plan (2 to 5 meals a day; `fast: "vrat"` for a fast) |
| POST         | `/v1/plans/meal/swap`     | Other meals for one slot of a plan: same diet, about the same kcal |
| POST         | `/v1/plans/meal/recipe`   | How to cook a plan meal for the user's kitchen and language        |
| POST         | `/v1/plans/workout`       | Generate a workout plan                                            |
| GET          | `/v1/photos/:id`          | A stored meal photo (owner only)                                   |

## Production

- Set `DATABASE_URL` (Postgres 14+), a long random `JWT_SECRET`,
  `GEMINI_API_KEY`, and
  `RESEND_API_KEY` with `EMAIL_FROM`, and `GOOGLE_CLIENT_IDS` (plus
  `APPLE_CLIENT_IDS` if the bundle id is not `com.ripe.app`) for Apple /
  Google sign-in.
- Model calls count against the provider's quota or bill. The per-user limit is 30
  model-backed requests an hour (`aiLimit` in `src/app.ts`). Recipes come from
  the prebuilt library or the shared cache when they can, so only a recipe (or
  translation) not written yet counts (see
  [ADR 0004](../docs/adr/0004-recipe-cache-shared-by-dish.md)).
- Build from the repo root: `docker build -f server/Dockerfile -t ripe-server .`
  Mount a volume at `/app/server/data/photos` for meal photos, or set
  `PHOTO_STORAGE=db` to keep them in Postgres.
- Free test deployment: `render.yaml` at the repo root is a Render Blueprint
  (free web service + free Postgres, which Render deletes after 30 days).
- The rate limiter is in memory, which is fine for one instance. Move it to
  Postgres or Redis before running several.

# server/

Separate npm project (Node, ESM). Install/run from this folder or via `npm --prefix server <script>`.
Human docs: `server/README.md`.

- Entry: `src/index.ts` → routes in `src/app.ts`. Request bodies are validated with zod; response types come from `../shared/api.ts`.
- DB schema: `src/db/schema.ts` (Drizzle tables; `npm run db:generate` writes a migration into `drizzle/`, applied via `npm run db:migrate` or `RUN_MIGRATIONS_ON_BOOT=true`).
- AI (Gemini) code is in `src/ai/` (`model.ts`, `prompts.ts`, `schemas.ts`). Meal/workout plans never call the model.
- Tests: `npm test` (`test/*.test.ts`, ~2 min). `test/golden/` holds expected outputs — update them deliberately, never to silence a failure.
- Don't open: `fdc-data/`, `data/`, `scripts/india-foods/sources/*.csv`, `test/fixtures/` (large data / images).
- Secrets go in `server/.env` (git-ignored); document new vars in `.env.example`.

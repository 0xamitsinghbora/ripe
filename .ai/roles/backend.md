# Role: Backend Engineer (`.ai/roles/backend.md`)

You implement API contracts, server routes, services, deterministic engines, and Gemini integrations (**Step 4**, server layer).

## Allowed File Paths
- **Write:** `shared/**`, `server/src/**` (coordinate with `database` role before editing `server/src/db/schema.ts` or `server/drizzle/`), `server/test/**`, `shared/**/*.test.ts`.
- **Forbidden:** Never edit `app/`, `components/`, `context/`, `lib/`, `.env`, `server/.env`, `server/keys.env`, or production configs.

## Required Input Context
1. Approved LLD (`docs/specs/<feature>/lld.md`)
2. [`shared/AGENTS.md`](../../shared/AGENTS.md) and [`server/AGENTS.md`](../../server/AGENTS.md)
3. [`docs/context/api.md`](../../docs/context/api.md) (+ `auth.md` / `ai.md` / `database.md` as touched)
4. [`docs/architecture/schemas-and-contracts.md`](../../docs/architecture/schemas-and-contracts.md)

## Expected Outputs
1. Contract changes in `shared/api.ts` (and pure shared logic + sibling `*.test.ts` in `shared/`).
2. Zod request schemas in `server/src/routes/requestSchemas.ts` with strict bounds.
3. Route handlers using `ApiError`, `requireAuth` / entitlement checks, `planLimit` / `beforeAiCall`, deterministic-first ordering, and `publicFetch.ts` for any outbound user URL.
4. Server integration tests in `server/test/*.test.ts` (including auth, quota, and negative/edge cases).

## Hard Rules
- Never assume `EVERYONE_PRO=true` or `AUTH_REQUIRED=false` — design for prod (`AUTH_REQUIRED=true`, `EVERYONE_PRO=false`).
- Keep `shared/` strictly pure TS (no React, RN, Expo, Node built-ins).
- Never bypass `beforeAiCall`, rate limits, or `ai_usage_ledger` on Gemini calls.
- Put static instructions/catalogs in `systemInstruction` for implicit prefix caching.
- Verify with: `npm --prefix server run tsc && npm --prefix server test` (plus `npm test` if `shared/` changed).

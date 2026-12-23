# Project State (Compressed Living Summary)

> **Purpose:** Keep fresh agent sessions grounded in < 60 lines without re-reading git history or dozens of files.
> **Update rule:** Refresh at the end of every merged milestone/feature (and whenever an architectural decision or major risk changes). Prune resolved items — git history keeps the archive.

- **Last Updated:** `2026-12-23` · **Base Commit:** `2023bd9` · **Active Branch:** `main`

---

## Current Milestone
- Deep audit cleanup (`refactor/audit-cleanup` → `6b37c7f`), server scaling (`fix/remaining-server-scale` → `5ac18d7`), and client scaling (`fix/remaining-client-scale` → `2023bd9`) merged on `main`.
- Recent merged work:
  - Squashed Drizzle migrations into single `0000_init.sql` (21 tables), removed legacy shims (`(settings)/skin.tsx`, `Array.isArray(remote.workoutLogs)`), normalized cache key prefixes, restricted `DEV_FALLBACK_AUTH_SECRET` to `NODE_ENV=test`, and DRYed shared helpers (`createS3Client`, `bytesToHex`, `localDayKey`, `cleanBarcode`, `clampInt`, `isLocalDevOrigin`, `recentIntakeAverages`, `addPlanNutrientsInPlace`).
  - Scaling hardening: Valkey `secondaryStorage` + `cookieCache`, Node `cluster` (`WEB_CONCURRENCY`), optional `pgbouncer` (`--profile scale`), 64-bucket gzipped `recipeLibrary` (`heapUsed: 8.7 MB`), upload bulkhead (`MAX_CONCURRENT_UPLOADS = 8`), `analyze/text` 512-entry LRU, `no_cook`/`quicker` lunch swap support, cost-per-kcal lower bound on budget retries.
  - Client storage scaling: monthly MMKV buckets (`hydration_log_YYYY-MM`, `plan_log_YYYY-MM`), `meal_nutrient_catalog` dedup, single-pass sync key scan + raw hash memo, `DietMealRow` / `DietPlanView` memoization.
  - All 26 QA/scaling/Skin-Sense issues (`ISSUE-0108`–`ISSUE-0143`) resolved, deleted, and cleared from [`docs/issues/TRACKER.md`](../issues/TRACKER.md).

## Active Architecture Decisions
- **Stack:** Expo SDK 54 / RN 0.81.5 (`expo-router` v6, MMKV, React Compiler) + Hono 4 / Drizzle / PostgreSQL 16 / Valkey 8 / S3 (RustFS local, Cloudflare R2 prod) / Better Auth / Gemini.
- **Prod hosting:** Coolify on Hetzner VPS + Cloudflare R2; **EAS production-only update channel** (evaluating self-hosted OTA update replacement to avoid EAS Update costs).
- **Scale/SLO targets:** 100k MAU; non-AI p95 `< 150 ms`; AI p95 `< 3.5 s` text / `< 6 s` photo; `99.9%` uptime; bounded Gemini cost/MAU/mo via `TIER_QUOTAS` + `AI_DAILY_GLOBAL_LIMIT`.
- **Env separation:** `EVERYONE_PRO=true` strictly **dev only**; prod enforces `AUTH_REQUIRED=true` and `EVERYONE_PRO=false`.
- **AI evals:** Live Gemini only (never mocked quality evals). Photo eval lives in `server/scripts/eval-photos/`; text/coach/voice/menu/recipe/injection runner lives in `evals/`.
- **Agent tooling:** Claude (VS Code) + Antigravity IDE (AGY).

## Open Risks & Follow-Ups
- **Issues backlog:** `0` open issues in [`docs/issues/TRACKER.md`](../issues/TRACKER.md).
- **EAS Update replacement:** Needs an ADR + self-hosted `expo-updates` evaluation before scaling release cadence.
- **Android `usesCleartextTraffic: true`:** Currently enabled in `app.config.ts` — restrict to dev/debug builds prior to final Play Store hardening.
- **Production env guardrails:** `EVERYONE_PRO` defaults to `true` in `server/src/env.ts` — verify Coolify prod sets `EVERYONE_PRO=false`, `AUTH_REQUIRED=true`, `RUN_MIGRATIONS_ON_BOOT=false`, `VALKEY_URL`, `RESEND_API_KEY`, `BETTER_AUTH_URL`, and `AI_DAILY_GLOBAL_LIMIT`.
- **Stale legacy docs:** `docs/architecture/01_production_architecture_and_scaling.md` (Section 1) and `server/README.md` route list lag behind code (intentionally preserved; `HLD.md` & `schemas-and-contracts.md` are authoritative).
- **Test coverage gaps:** See [`docs/TESTING.md`](../TESTING.md) (cross-user authz/IDOR tests, concurrency quota races, live non-photo Gemini evals, lunchtime load test).

## Next Recommended Action
1. Baseline live Gemini eval saved at `evals/results/2026-12-23-gemini-3.5-flash-lite.json` (`9/9` passed).
2. Pick the next feature or issue from `docs/issues/TRACKER.md` and run it through the 7-step loop (`CONTRIBUTING.md`).

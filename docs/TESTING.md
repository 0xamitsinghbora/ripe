# Testing Matrix & Coverage Guide (`docs/TESTING.md`)

Maps Ripe's automated tests, local E2E flows, live Gemini evals, and CI pipelines to the 9-stage strategy in [`docs/testing/cal_ai_testing_pipeline_non_technical_overview.md`](./testing/cal_ai_testing_pipeline_non_technical_overview.md).

---

## 1. Quick Command Reference

| Layer / Purpose | Command | Time | Dependencies |
| --- | --- | --- | --- |
| **Typecheck** (app + shared + server) | `npm run typecheck` | ~15–30s | None |
| **Lint** (ESLint strict + UI guardrails) | `npm run lint` | ~20–40s | None |
| **Unit tests** (`lib/`, `shared/`, `scripts/e2e/`) | `npm test` | ~5–10s | None (`1,079+` tests) |
| **Fast gate** (runs on `git push`) | `npm run check:quick` | ~1–1.5m | None |
| **Full gate** (app + server + golden) | `npm run verify` *(or `npm run check`, `./scripts/verify.sh`)* | ~3–3.5m | Local Postgres (`npm run db:up`) |
| **Server tests only** | `npm --prefix server test` | ~2m | Local Postgres (uses ephemeral DB per process) |
| **Impacted E2E flow preview** | `npm run e2e:plan` | ~2s | Git history |
| **Maestro E2E flow** (local Android) | `npm run e2e:flow -- <id>` | ~1–2m/flow | `npm run e2e:server` + `RIPE_E2E=1` build + local ADB |
| **Photo accuracy eval (live Gemini)** | `npm run eval:photos` | ~2–5m | `GEMINI_API_KEY` + food DB |
| **LLM feature evals (live Gemini)** | `npm run eval:llm` | ~1–3m | `GEMINI_API_KEY` (or running API for `--mode api`) |
| **Lunchtime-rush load test** | `npm --prefix server run load:rush -- --url http://localhost:8000 --concurrency 80 --requests 400` | ~10–30s | Running API server (+ `--token` for auth routes) |
| **Security audit (local)** | `npm audit --audit-level=high && npm --prefix server audit --audit-level=high` | ~10s | Network |

---

## 2. Test Inventory by Suite

| Suite | Location | Count | What It Covers |
| --- | --- | --- | --- |
| **Client unit tests** | `lib/**/*.test.ts` | 185 files | Auth/session/attestation, MMKV repos, API responseCache, unit conversions, meal/workout/coach/cycle/skin/pricing logic |
| **Shared pure tests** | `shared/**/*.test.ts` | 19 files | Nutrition math, BMR/TDEE, macro targets, festivals, conflicts, pricing catalog, STT cleanup, voice workout parser, skin rules |
| **E2E tooling tests** | `scripts/e2e/**/*.test.ts` | 9 files | Flow selection, layout checks, redbox check, visual diff, CI reporting |
| **Server integration tests** | `server/test/*.test.ts` | 42 files | HTTP routes, Better Auth, billing webhooks, attestation, family rules, food/India DB, SSRF (`publicFetch`), cache, safety, golden plans |
| **Golden snapshots** | `server/test/golden/*.json` | 4 files | Deterministic meal plan snapshots (update intentionally, never to silence failures) |
| **Maestro E2E flows** | `.maestro/audit/*.yaml` | ~65+ flows | Onboarding, Today, camera/manual meal, meal plan, workout, coach, settings, family, pro, skin, health consent |
| **Live Gemini photo eval** | `server/scripts/eval-photos/` | 1 runner + baseline | Weighed-plate meal photo accuracy vs. `ground-truth.json` |
| **Live Gemini LLM evals** | `evals/` | 1 runner + starter cases | Coach Q&A, text meal, corrections, menu scan, voice workout, recipe, URL prompt-injection probes |

---

## 3. Alignment with the 9-Stage Pipeline

| Stage | Current Status | Automated Where |
| --- | --- | --- |
| 1. Instant spellcheck & contract | Active | `.githooks/pre-commit`, `.githooks/pre-push`, `npm run typecheck`, `npm run lint` |
| 2. Security & App Store gate | Active (PR CI) | `.github/workflows/security.yml` (`gitleaks` + `npm audit`) + `.ai/SECURITY.md` |
| 3. Math & logic double-check | Active | `npm test` (`lib/`, `shared/`) |
| 4. Bouncer & billing protector | Partial | `server/test/` (`authRoutes`, `billing`, `attestation`, `familyRoutes`, `publicFetch`, `safety`) |
| 5. AI accuracy exam (live Gemini) | Active (photos) + Scaffolded (LLM) | `server/scripts/eval-photos/` + `evals/run.ts` |
| 6. Smoothness & speed check | Gap | Manual profiling on local Android hardware |
| 7. Real-user walkthrough (E2E) | Active (manual CI + local) | `.maestro/audit/` + `.github/workflows/e2e-ui-matrix.yml` |
| 8. Rush-hour & budget-phone stress | Gap | Planned k6/autocannon lunchtime-rush script + low-end Android check |
| 9. Live safety net & drift monitor | Wired (prod env pending) | Sentry + PostHog + `meal_corrections` + `ai_usage_ledger` |

---

## 4. Highest-Priority Test Coverage Gaps

1. **Cross-user authorization / IDOR matrix:** **Automated** in `server/test/idorAuthz.test.ts` (unauth `401` + cross-user isolation across `/v1/photos`, `/v1/progress-photos`, `/v1/skin/check-ins`, `/v1/sync/state`, `/v1/sync/inbox`, `/v1/me`, session revocation, `/v1/family`, and account deletion). Run against Postgres (`npm run db:up`).
2. **Concurrent AI quota & idempotency race tests:** **Automated** in `server/test/quotaAndIdempotency.test.ts` (parallel Tier-3 `1/day`, paid `10/day`, Tier-1 `3` lifetime, concurrent refunds floored at `0`, subscription upsert & `mcp_inbox_items` idempotency, global daily budget, and shared Valkey rate limiter).
3. **Live Gemini non-photo baselines:** Saved under `evals/results/` (`2026-12-23-gemini-3.5-flash-lite.json`, `2026-12-24-gemini-3.5-flash-lite.json`, `2026-12-24-skin-vision-gemini-3.5-flash-lite.json`). Re-run when prompts/models change.
4. **Timezone midnight rollover & DST boundaries:** **Automated** in `server/test/quotaTimezone.test.ts` (IST `18:30 UTC`, LK/PK/BD/NP offsets, leap-day/year rollover, US/GB/AU DST monotonicity) and `lib/progress/streaks.test.ts` (local midnight, night-shift `dayRolloverMinutes`, paused/skipped bridges, DST-safe `addLocalDays`).
5. **Lunchtime rush load test (100k MAU readiness):** **Scripted** via `npm --prefix server run load:rush` (`server/scripts/load-test/lunchtimeRush.ts`, unit-tested in `server/test/lunchtimeRushStats.test.ts`). Execute against a live Docker/staging API + PgBouncer (`--profile scale`) to record real p95 `< 150 ms` measurements.
6. **Budget Android device check:** Still **pending** — requires a physical mid-range Android device attached over ADB to profile photo memory usage and scroll performance with 60+ days of logged meals.

---

## 5. Rules for Updating Tests
- Every pure function added in `lib/` or `shared/` must have a sibling `*.test.ts`.
- Never weaken assertions, skip failing tests, or overwrite `server/test/golden/` to silence a regression.
- Never use mocks/fakes in `evals/` or `eval:photos` to claim LLM quality passed.
- Local E2E runs **only** on local Android devices/emulators (no Expo cloud simulators).
- Store all E2E audit outputs and reports under `docs/testing/` (`docs/testing/e2e-artifacts/` is gitignored).

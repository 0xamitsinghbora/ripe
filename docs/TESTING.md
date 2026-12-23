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

1. **Cross-user authorization / IDOR matrix:** Systematic tests proving User B cannot read/delete/overwrite User A's `photos`, `user_sync_state`, `family`, or `subscriptions` across every authenticated route.
2. **Concurrent AI quota & idempotency race tests:** Parallel requests from the same user hitting the final free scan quota and double-tapped meal scan/billing sync requests under Valkey.
3. **Live Gemini non-photo baselines:** Populate and commit first baseline run for `evals/datasets/cases.json` (`evals/results/`) covering coach, text meal, corrections, menu scan, voice workout, recipe, and prompt-injection probes.
4. **Timezone midnight rollover & streak boundaries:** Expand edge-case tests around IST (`+05:30`), DST transitions, and server-side `quotaDayKey` resets.
5. **Lunchtime rush load test (100k MAU readiness):** Add a repeatable load script (e.g., 50–100 concurrent photo/plan/sync requests while Gemini responds slowly) to validate p95 `< 150 ms` non-AI latency and `DATABASE_POOL_MAX` / PgBouncer sizing.
6. **Budget Android device check:** Periodic manual run on a mid-range physical Android device over ADB to verify photo memory usage and scroll performance with 60+ days of logged meals.

---

## 5. Rules for Updating Tests
- Every pure function added in `lib/` or `shared/` must have a sibling `*.test.ts`.
- Never weaken assertions, skip failing tests, or overwrite `server/test/golden/` to silence a regression.
- Never use mocks/fakes in `evals/` or `eval:photos` to claim LLM quality passed.
- Local E2E runs **only** on local Android devices/emulators (no Expo cloud simulators).
- Store all E2E audit outputs and reports under `docs/testing/` (`docs/testing/e2e-artifacts/` is gitignored).

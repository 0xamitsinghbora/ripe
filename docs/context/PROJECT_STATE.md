# Project State (Compressed Living Summary)

> **Purpose:** Keep fresh agent sessions grounded in < 60 lines without re-reading git history or dozens of files.
> **Update rule:** Refresh at the end of every merged milestone/feature (and whenever an architectural decision or major risk changes). Prune resolved items — git history keeps the archive.

- **Last Updated:** `2026-12-23` · **Base Commit:** `82c14cf` · **Active Branch:** `chore/ai-ready-foundation`

---

## Current Milestone
- Converting repository to an **AI-ready, spec-driven codebase** (Phases 1–5) without altering app/server business logic.
- Recent merged work:
  - Deep unslopify & decomposition of large modules (`b4469eb`) + squashed Drizzle migrations (`26d2af8`)
  - Cycle phase targets (`ISSUE-0093`) & ovulation/multi-cycle calendar (`ISSUE-0094`)
  - Issues `0108–0132` and testing overview added to `docs/` (`82c14cf`)

## Active Architecture Decisions
- **Stack:** Expo SDK 54 / RN 0.81.5 (`expo-router` v6, MMKV, React Compiler) + Hono 4 / Drizzle / PostgreSQL 16 / Valkey 8 / S3 (RustFS local, Cloudflare R2 prod) / Better Auth / Gemini.
- **Prod hosting:** Coolify on Hetzner VPS + Cloudflare R2; **EAS production-only update channel** (evaluating self-hosted OTA update replacement to avoid EAS Update costs).
- **Scale/SLO targets:** 100k MAU; non-AI p95 `< 150 ms`; AI p95 `< 3.5 s` text / `< 6 s` photo; `99.9%` uptime; bounded Gemini cost/MAU/mo via `TIER_QUOTAS` + `AI_DAILY_GLOBAL_LIMIT`.
- **Env separation:** `EVERYONE_PRO=true` strictly **dev only**; prod enforces `AUTH_REQUIRED=true` and `EVERYONE_PRO=false`.
- **AI evals:** Live Gemini only (never mocked quality evals). Photo eval lives in `server/scripts/eval-photos/`; text/coach/voice/menu/recipe/injection runner lives in `evals/`.
- **Agent tooling:** Claude (VS Code) + Antigravity IDE (AGY).

## Open Risks & Follow-Ups
- **Issues backlog:** Active issues tracked in [`docs/issues/TRACKER.md`](../issues/TRACKER.md) (through `issue-0132.md`).
- **EAS Update replacement:** Needs an ADR + self-hosted `expo-updates` evaluation before scaling release cadence.
- **Android `usesCleartextTraffic: true`:** Currently enabled in `app.config.ts` — restrict to dev/debug builds prior to final Play Store hardening.
- **`DEFAULT_MODEL` deprecation (`gemini-2.5-flash-lite`):** Live Gemini API returned HTTP 404 on `2026-12-23` ("no longer available to new users; use `gemini-3.5-flash-lite`"). `server/src/ai/model.ts` was left untouched during this docs conversion — update `DEFAULT_MODEL` via a dedicated fix/PR.
- **Production env guardrails:** `EVERYONE_PRO` defaults to `true` in `server/src/env.ts` — verify Coolify prod sets `EVERYONE_PRO=false`, `AUTH_REQUIRED=true`, `RUN_MIGRATIONS_ON_BOOT=false`, `VALKEY_URL`, `RESEND_API_KEY`, `BETTER_AUTH_URL`, and `AI_DAILY_GLOBAL_LIMIT`.
- **Stale legacy docs:** `docs/architecture/01_production_architecture_and_scaling.md` (Section 1) and `server/README.md` route list lag behind code (intentionally preserved; `HLD.md` & `schemas-and-contracts.md` are authoritative).
- **Test coverage gaps:** See [`docs/TESTING.md`](../TESTING.md) (cross-user authz/IDOR tests, concurrency quota races, live non-photo Gemini evals, lunchtime load test).

## Next Recommended Action
1. Baseline live Gemini eval saved at `evals/results/2026-12-23-gemini-3.5-flash-lite.json` (`9/9` passed).
2. Fix `DEFAULT_MODEL` deprecation (`gemini-2.5-flash-lite` -> `gemini-3.5-flash-lite` in `server/src/ai/model.ts`) via a dedicated fix/PR.
3. Pick the next feature or issue from `docs/issues/TRACKER.md` and run it through the 7-step loop (`CONTRIBUTING.md`).

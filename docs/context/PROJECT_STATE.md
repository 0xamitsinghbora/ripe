# Project State (Compressed Living Summary)

> **Purpose:** Keep fresh agent sessions grounded in < 60 lines without re-reading git history or dozens of files.
> **Update rule:** Refresh at the end of every merged milestone/feature (and whenever an architectural decision or major risk changes). Prune resolved items — git history keeps the archive.

- **Last Updated:** `2026-12-25` · **Base Commit:** `aaca93d` · **Active Branch:** `feat/mcp-plugin`

---

## Current Milestone
- Skin Sense completion pass merged on `main`: tone/fragrance preferences, 363-entry INCI dictionary, `skinCycle` card, owned-products 2-week ramp card (incl. `benzoyl_peroxide` & `retinoid`), reaction notes + history, photo compare card (dedupe-safe), offline check-in timeline fallback (`skin_local_timeline_v1`) + pending delete queue (`skin_pending_deletes_v1`), `progressPhotoRoutes` + cross-device body photo restore (`listProgressPhotos("body")`), client-side Pro gate on bottle OCR (`scan.tsx`, secondary banner keeps single ink CTA), live `expo-camera` viewfinder (`SkinCameraView.tsx`) + Skia 128 px brightness/blur pre-upload gate (`photoQuality.ts`, `checkLocalPhotoQuality.ts`), **automatic cloud backup** (no consent/opt-in toggle) for all 5 Skin Sense settings keys + body/face progress photos (`ripe-progress`), `eval:skin` script + fixtures (`5/5` live Gemini vision/OCR pass), `4/4` live Gemini text skin evals pass, `4/4` Maestro flows pass on `Small_Phone` (`RIPE_E2E=1`), dark + light mode & live camera ADB screenshots saved under `docs/testing/skin-sense/`.
- Fitness OS Ep 1 parity (`af7677e`) and gap-fix pass (`179f211`) merged on `main`: auto-set steps/sleep targets with feedback, Health Connect `Steps` + `SleepSession` monthly history (`daily_inputs_YYYY-MM`, manual-wins, `READ_SLEEP` added in `app.config.ts`), `DailyInputsSheet` fallback + 1–5 stress rating, upper/lower waist split, blood/cardio/VO₂ max markers (with delete + undo), 52-week summary (`useSyncExternalStore` live reactivity), lifestyle conditions on Progress, and non-PII PostHog events.
- Recent merged work:
  - Instagram Reel/Post watcher and share targets (`5ee3cd1`, `8c51dfa`).
  - Squashed Drizzle migrations into `0000_init.sql` (21 tables) + additive `0001_groovy_big_bertha.sql` (`daily_inputs`, `health_markers` on `user_sync_state`).
  - Scaling hardening: Valkey `secondaryStorage` + `cookieCache`, Node `cluster` (`WEB_CONCURRENCY`), optional `pgbouncer` (`--profile scale`), 64-bucket gzipped `recipeLibrary` (`heapUsed: 8.7 MB`), upload bulkhead (`MAX_CONCURRENT_UPLOADS = 8`), `analyze/text` 512-entry LRU, `no_cook`/`quicker` lunch swap support, cost-per-kcal lower bound on budget retries.
  - Client storage scaling: monthly MMKV buckets (`hydration_log_YYYY-MM`, `plan_log_YYYY-MM`), `meal_nutrient_catalog` dedup, single-pass sync key scan + raw hash memo, `DietMealRow` / `DietPlanView` memoization.
  - All 26 QA/scaling/Skin-Sense issues (`ISSUE-0108`–`ISSUE-0143`) resolved, deleted, and cleared from [`docs/issues/TRACKER.md`](../issues/TRACKER.md).

## Active Architecture Decisions
- **Stack:** Expo SDK 54 / RN 0.81.5 (`expo-router` v6, MMKV, React Compiler) + Hono 4 / Drizzle / PostgreSQL 16 / Valkey 8 / S3 (RustFS local, Cloudflare R2 prod) / Better Auth / Gemini.
- **Prod hosting:** Coolify on Hetzner VPS + Cloudflare R2; **EAS production-only update channel** (evaluating self-hosted OTA update replacement to avoid EAS Update costs).
- **Scale/SLO targets:** 100k MAU; non-AI p95 `< 150 ms`; AI p95 `< 3.5 s` text / `< 6 s` photo; `99.9%` uptime; bounded Gemini cost/MAU/mo via `TIER_QUOTAS` + `AI_DAILY_GLOBAL_LIMIT`.
- **Two-track setup (`AGENTS.md`, `infra.md`):**
  1. **Development:** Everything local — Docker (`postgres`, `valkey`, RustFS S3 buckets incl. `ripe-progress`), local Android emulator, `EVERYONE_PRO=true` (all Pro features unlocked, no payment setup).
  2. **Production:** Coolify on Hetzner VPS + Cloudflare R2 (`ripe-photos`, `ripe-ota`, `ripe-progress`) + payments configured, with `AUTH_REQUIRED=true` and `EVERYONE_PRO=false`.
- **Env separation:** Never block local dev tasks on prod R2/Coolify/payment setup. Note: `EVERYONE_PRO` defaults to `true` in `server/src/env.ts`.
- **AI evals:** Live Gemini only (never mocked quality evals). Photo eval lives in `server/scripts/eval-photos/`; text/coach/voice/menu/recipe/injection runner lives in `evals/`.
- **Agent tooling:** Claude (VS Code) + Antigravity IDE (AGY).

## Open Risks & Follow-Ups
- **Issues backlog:** `0` open issues (`ISSUE-0001` MCP Plugin `fixed` on `feat/mcp-plugin`, ready for PR/merge) in [`docs/issues/TRACKER.md`](../issues/TRACKER.md).
- **EAS Update replacement:** Needs an ADR + self-hosted `expo-updates` evaluation before scaling release cadence.
- **Android `usesCleartextTraffic: true`:** Currently enabled in `app.config.ts` — restrict to dev/debug builds prior to final Play Store hardening.
- **Production env guardrails:** `EVERYONE_PRO` defaults to `true` in `server/src/env.ts` — verify Coolify prod sets `EVERYONE_PRO=false`, `AUTH_REQUIRED=true`, `RUN_MIGRATIONS_ON_BOOT=false`, `VALKEY_URL`, `RESEND_API_KEY`, `BETTER_AUTH_URL`, and `AI_DAILY_GLOBAL_LIMIT`.
- **Stale legacy docs:** `docs/architecture/01_production_architecture_and_scaling.md` (Section 1) and `server/README.md` route list lag behind code (intentionally preserved; `HLD.md` & `schemas-and-contracts.md` are authoritative).
- **Remote MCP Plugin (merged):** Streamable HTTP `/mcp` + OAuth 2.1/PKCE (`S256`) + **v2 consumer funnel** (`trial_21d` mode with `7`-day default trial, RFC 7591 DCR `POST /oauth/register`, Google/Apple `/oauth/social` bridge, 3-turn region-aware `mcp_onboarding` + `quickEstimate`, deterministic `get_21_day_plan` returning Days 1–3 preview for free/trial vs. full 7-day cycle for Pro at `$0` LLM cost, pain-triggered CTAs + `?src=` attribution, OS-smart `/open` bridge + `/open/go` click tracking, lifecycle email templates + Plan Ready Resend hook, RevenueCat double-billing guard, conflict-safe `mcp_inbox_items` + mobile MMKV merge). Docs in [`docs/marketing/`](../marketing/README.md). `typecheck: 0`, `eslint: 0`, `shared/analytics` `4/4`, server MCP `18/18`.
- **Test coverage gaps:** See [`docs/TESTING.md`](../TESTING.md) (cross-user authz/IDOR tests, concurrency quota races, live non-photo Gemini evals, lunchtime load test).

## Next Recommended Action
1. Baseline live Gemini eval saved at `evals/results/2026-12-23-gemini-3.5-flash-lite.json` (`9/9` passed).
2. Pick the next feature or issue from `docs/issues/TRACKER.md` and run it through the 7-step loop (`CONTRIBUTING.md`).

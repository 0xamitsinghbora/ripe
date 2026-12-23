# Ripe — Baseline High-Level Design (HLD)

> **Status:** Baseline (reverse-engineered from repository as of `2026-12-23`, commit `82c14cf`)
> **Note:** Existing planning doc [`01_production_architecture_and_scaling.md`](./01_production_architecture_and_scaling.md) is preserved intact for historical reference, but its Section 1 audit predates auth, Valkey quotas, S3/R2 storage, cloud sync, `esbuild` Docker builds, and Sentry/PostHog — this file is the **current** baseline.

---

## 1. System Overview

**Ripe** is a local-first nutrition and training mobile app (iOS & Android) backed by a lightweight TypeScript HTTP API server.

- **Client:** Expo SDK 54 / React Native 0.81.5 / React 19.1 (`reactCompiler: true`) / `expo-router` v6 (`typedRoutes: true`), MMKV local persistence, Plus Jakarta Sans UI system, Android home-screen widgets (`react-native-android-widget`), on-device OCR (`react-native-executorch`), Health Connect (Android), RevenueCat (`react-native-purchases`), PostHog, Sentry.
- **API Server (`server/`):** Node 22 ESM, Hono 4, Drizzle ORM + PostgreSQL 16 (`postgres-js`), Valkey/Redis (`ioredis`), S3-compatible object storage (local RustFS / Cloudflare R2 via `@aws-sdk/client-s3`), Better Auth, Google Gemini (`@google/genai`), Zod 4, bundled with `esbuild`.
- **Shared Core (`shared/`):** Pure TypeScript (no React, RN, Expo, or Node built-ins) housing the HTTP contract (`shared/api.ts`), domain types (`shared/domain.ts`), deterministic nutrition math (`shared/nutrition/`), deterministic meal/workout planning engines (`shared/planning/`), pricing catalog (`shared/pricing/`), skin/body/legal/family modules.

---

## 2. Production & Development Architecture

```mermaid
flowchart LR
    Mobile["Ripe Mobile App (iOS / Android + MMKV)"] -->|"HTTPS + Bearer"| CF["Cloudflare (DNS / TLS / WAF)"]
    Mobile -->|"Presigned PUT (photo)"| R2["Cloudflare R2 (7d lifecycle expiry)"]
    CF --> Coolify["Coolify Reverse Proxy (Hetzner VPS)"]

    subgraph VPS["Hetzner VPS (Coolify-managed)"]
        Coolify --> API["Hono API (dist/index.js) + Better Auth"]
        API --> Valkey["Valkey 8 (Quotas, Rate Limits, Cache, Nonces)"]
        API --> PG["PostgreSQL 16 (Users, Subs, Sync, Logs)"]
    end

    API -->|"Vision / Coach / Recipes / Parsing"| Gemini["Google Gemini API"]
    API -->|"Product Barcode Lookup"| OFF["Open Food Facts"]
    API -->|"Recipe Import (SSRF-safe)"| Web["Public Web Pages"]
    API -->|"Email OTP"| Resend["Resend API"]
    Billing["RevenueCat / Stripe / Razorpay"] -->|"Signed Webhooks"| CF
    API -.-> Obs["Sentry + PostHog (consent-gated)"]
```

### Environment Separation (Dev vs. Prod)
| Concern | Development (Local) | Production |
| --- | --- | --- |
| **Compute / PaaS** | Local Node (`npm --prefix server run dev`) + Docker Compose | Coolify on Hetzner VPS (`server/Dockerfile`, compiled `dist/index.js`) |
| **Database** | `postgres:16-alpine` (`npm run db:up`) | PostgreSQL 16 (Coolify-managed on VPS) + encrypted off-site backups |
| **Cache / Limits** | `valkey/valkey:8-alpine` (optional fallback to memory) | Valkey 8 (`VALKEY_URL` required so limits/nonces survive replicas) |
| **Object Storage** | Local RustFS (`rustfs/rustfs:latest`, bucket `ripe-photos`, 7d expiry) | Cloudflare R2 (`PHOTO_STORAGE=s3`, 7d expiry) |
| **Auth** | `AUTH_REQUIRED=false` (optional); OTP logs to stdout if no `RESEND_API_KEY` | `AUTH_REQUIRED=true`, `BETTER_AUTH_SECRET` (>=32B), `RESEND_API_KEY` required |
| **Pro / Entitlements** | `EVERYONE_PRO=true` (**dev only**) | `EVERYONE_PRO=false` (real RevenueCat / Stripe / Razorpay gates) |
| **Mobile Builds & OTA** | Local Android dev builds / emulator (`RIPE_E2E=1` for Maestro) | EAS production build + production update channel only *(evaluating self-hosted OTA update replacement to avoid EAS Update costs)* |
| **AI Evals & E2E** | Scripted AI server (`npm run e2e:server`) for Maestro; live Gemini for `evals/` & `eval:photos` | Paid Gemini API billing tier + `AI_DAILY_GLOBAL_LIMIT` circuit breaker |

---

## 3. Core Architectural Principles

1. **Deterministic-first (90/10 core):**
   - Meal plans, swaps, workout plans, progression, TDEE recalibration, macro math, and nutrient resolution (`server/src/food/fdc/`, `server/src/food/india/`, `shared/planning/`, `shared/nutrition/`) never call Gemini.
   - Voice workout parsing, plan constraint parsing, meal corrections, recipe lookups (prebuilt library → cache → model), and coach FAQs (`coachTemplates.ts`) run deterministic logic first and escalate to Gemini only when unmatched or ambiguous.
2. **Local-first mobile client:**
   - All client persistence goes through MMKV repositories (`lib/db/repositories/`).
   - Server sync (`GET/PUT /v1/sync/state`) mirrors profile, logs, plans, and settings for signed-in users.
   - All API calls flow through `lib/api/client.ts` with client-side LRU response caching and in-flight coalescing (`lib/api/responseCache.ts`).
3. **Contract-driven separation:**
   - `shared/api.ts` is the sole HTTP contract (types only). Server validates inputs with Zod (`server/src/routes/requestSchemas.ts`).
   - App never imports from `server/`; `shared/` never imports platform APIs.
4. **Defense-in-depth AI cost control:**
   - Per-IP sliding limits (`aiLimit`: 30/hr, `planLimit`: 60/hr, etc.) backed by Valkey.
   - Per-user tier quotas (`shared/pricing/catalog.ts` — Tier 1 lifetime free, Tier 3 daily free, Paid daily cap) with HMAC-hashed email `quota_tombstones` surviving account deletion + re-signup.
   - Global daily Gemini call circuit breaker (`AI_DAILY_GLOBAL_LIMIT`).
   - Static system instructions placed before dynamic user content for Gemini implicit prefix caching (`photoSystemPrompt` caches the Indian food catalog).
   - `ai_usage_ledger` logs every model call's token usage.

---

## 4. Scale, Reliability & Cost Targets (100k MAU)

> Targets below are engineering guardrails agreed for the **100k MAU** stage (Coolify + Hetzner VPS + Cloudflare R2). Refine exact numbers inside feature Specs/HLDs and verify with load tests before Stage 2 launch.

| Metric | Target | Current Repo Mechanism | Gap / Next Step |
| --- | --- | --- | --- |
| **Target Scale** | **100k MAU** (bursty breakfast/lunch/dinner traffic) | Hono + Valkey + compiled `esbuild` + `DATABASE_POOL_MAX` | Add PgBouncer (`DATABASE_PREPARE=false`) and read replicas/horizontal API workers when CPU/DB saturates |
| **Non-AI API p95 Latency** | `< 150 ms` (health/sync/plans/barcode cached) | In-memory FDC/India food stores, Valkey cache, Hono compression | Add load test script (lunchtime rush) and server p95 alerting in Sentry |
| **AI API p95 Latency** | `< 3.5 s` text · `< 6 s` photo | `gemini-2.5-flash-lite` (text, `thinking: minimal`), `gemini-3.5-flash-lite` (photo, `medium` res), presigned R2 uploads, photo hash dedupe | Track endpoint p95 in Sentry/PostHog; enforce timeout caps (`DEFAULT_TIMEOUT_MS = 60_000`) |
| **Availability / Uptime** | `99.9%` API uptime (graceful offline fallback on device) | `/health` checks Postgres (5s cached), deterministic offline engines, local MMKV | Configure external uptime monitor + automated encrypted `pg_dump` backups to R2 |
| **Max Gemini Cost** | **TBD hard cap per active user/month** — target `<= \$0.05–\$0.15/MAU/mo` blended (Tier 3 lower, Paid higher; enforce via `AI_DAILY_GLOBAL_LIMIT` + `TIER_QUOTAS`) | `ai_usage_ledger`, `TIER_QUOTAS`, `quota_tombstones`, prefix caching, deterministic templates | Set explicit `AI_DAILY_GLOBAL_LIMIT` in prod Coolify env and build daily spend alert from `ai_usage_ledger` |

---

## 5. Key Subsystems & Source Locations

| Subsystem | Server | Shared | App / Client |
| --- | --- | --- | --- |
| Auth & Sync | `server/src/auth/`, `routes/authAndSync.ts` | `shared/api.ts` | `lib/auth/`, `lib/sync/`, `app/auth/callback.tsx` |
| Billing & Quotas | `routes/billingRoutes.ts`, `services/billing.ts`, `services/entitlements.ts` | `shared/pricing/` | `lib/pricing/`, `app/app/(settings)/pro.tsx` |
| Meal Analysis & Foods | `routes/mealRoutes.ts`, `services/foods.ts`, `services/photos.ts`, `food/` | `shared/food/`, `shared/barcode.ts` | `lib/meal/`, `lib/food/`, `lib/ocr/`, `app/app/(add)/` |
| Plans & Recipes | `routes/planRoutes.ts`, `plans/`, `services/recipes.ts`, `net/publicFetch.ts` | `shared/planning/`, `shared/plans/` | `lib/mealPlan/`, `lib/workout/`, `app/app/(mealPlan)/`, `app/app/(workout)/` |
| Coach & Recalibration | `routes/coachingRoutes.ts`, `ai/coachAnswer.ts`, `ai/coachTemplates.ts`, `nutrition/` | `shared/nutrition/`, `shared/body/` | `lib/coach/`, `lib/body/`, `lib/nutrition/`, `app/app/(coach)/` |
| Family | `routes/family.ts`, `family/rules.ts` | `shared/family.ts` | `lib/family/`, `components/family/` |
| Observability & Legal | `services/analytics.ts`, `services/sentry.ts`, `routes/legal.ts` | `shared/legal/` | `lib/analytics/`, `components/legal/` |

---

## 6. Known Architectural Risks & Follow-Ups

1. **EAS Update cost:** Production currently uses EAS Update (`app.config.ts`). Evaluate self-hosted OTA updates (e.g., custom `expo-updates` server on Coolify/R2) once release cadence warrants removing EAS Update billing.
2. **Stale existing docs:** `docs/architecture/01_production_architecture_and_scaling.md` Section 1 and `server/README.md` route list lag behind the actual implementation (preserved untouched per repo policy).
3. **Android cleartext traffic:** `app.config.ts` sets `usesCleartextTraffic: true` via `expo-build-properties` (helpful for local `adb reverse` / dev, should be reviewed/restricted before final Play Store hardening).
4. **Dev vs. Prod defaults:** `EVERYONE_PRO` defaults to `true` in `server/src/env.ts` — production Coolify env **must** explicitly set `EVERYONE_PRO=false`, `AUTH_REQUIRED=true`, `NODE_ENV=production`, `RUN_MIGRATIONS_ON_BOOT=false`, `VALKEY_URL`, `RESEND_API_KEY`, and `BETTER_AUTH_URL`.
5. **Large shared/server files:** `shared/plans/regionalDatabases.ts` (1,676 lines), `shared/domain.ts` (1,016 lines), `server/src/services/foods.ts` (853 lines), `shared/api.ts` (829 lines) increase agent context cost.

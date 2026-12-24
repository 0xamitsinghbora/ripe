# Context: Infrastructure, Dev/Prod Pipelines & Deployment

Load this file when touching Docker, Coolify, environment variables, EAS config, CI/CD workflows, or observability.

## Key Files
- Containers: `docker-compose.yml`, `server/Dockerfile`, `.dockerignore`
- Env schemas & examples: `server/src/env.ts`, `server/.env.example`, `.env.example`
- Expo/EAS config: `app.config.ts`, `eas.json`
- CI workflows: `.github/workflows/ci.yml`, `.github/workflows/security.yml`, `.github/workflows/e2e-ui-matrix.yml`
- Observability: `server/src/services/sentry.ts`, `server/src/services/analytics.ts`, `lib/analytics/`

## Two-Track Environment Model

All work splits strictly into two environments — never block **Development** tasks on **Production** infra (Cloudflare R2, Coolify, or payment setup):

1. **Development (local-only):**
   - Backend & storage run locally in Docker Compose (`postgres`, `valkey`, RustFS `s3` + `s3-init` creating `ripe-photos` 7d expiry, `ripe-ota` no expiry, and `ripe-progress` no expiry).
   - Mobile runs on local Android emulator / device over ADB (`RIPE_E2E=1` for Maestro).
   - `EVERYONE_PRO=true` — all Pro features allowed, no payment setup required.
2. **Production (Coolify VPS):**
   - Backend runs on Coolify (Hetzner VPS) behind Cloudflare, storage on Cloudflare R2 (`ripe-photos`, `ripe-ota`, `ripe-progress`).
   - `AUTH_REQUIRED=true`, `EVERYONE_PRO=false`, `RUN_MIGRATIONS_ON_BOOT=false`, payments configured (RevenueCat / Stripe / Razorpay).

## Target Deployment Topology
- **Production backend:** **Coolify** on a **Hetzner VPS** behind **Cloudflare** (DNS / TLS / WAF / `TRUSTED_PROXY=cloudflare`).
  - API runs compiled JS (`server/Dockerfile` multi-stage `esbuild` → `node dist/index.js`, non-root `USER node`, `/health` check).
  - Pre-deploy migration command: `node dist/db/migrate.js` (`RUN_MIGRATIONS_ON_BOOT=false`).
  - Database: **PostgreSQL 16** (Coolify-managed on VPS) with daily encrypted off-site backups to Cloudflare R2.
  - Cache/quotas/nonces: **Valkey 8** (`VALKEY_URL`).
  - Meal photos: **Cloudflare R2** (`PHOTO_STORAGE=s3`, `S3_BUCKET=ripe-photos`, **7-day** lifecycle expiry).
  - Self-hosted OTA bundles: **Cloudflare R2** (`S3_OTA_BUCKET=ripe-ota`, **no** expiry).
  - Skin & body progress photos: **Cloudflare R2** (`S3_PROGRESS_BUCKET=ripe-progress`, **no** expiry; private user-scoped access via `/v1/progress-photos/:id`).
  - Auth: **Better Auth** + **Resend** email OTP + Apple/Google OAuth.
- **Mobile builds & OTA updates:**
  - Local dev/testing: **local Android device or local emulator only** (`npm run android`, `RIPE_E2E=1` for Maestro). Never use Expo cloud builds/emulators.
  - Production releases: **EAS** (`production` build + `production` update channel only).
  - **Cost follow-up:** Evaluate replacing EAS Update with a self-hosted `expo-updates`-compatible server (hosted on Coolify + Cloudflare R2) to eliminate paid EAS Update usage. Track as an ADR before changing `app.config.ts`.

## Strict Dev vs. Prod Pipeline Separation

| Setting | Dev / Local | Production (Coolify) |
| --- | --- | --- |
| `NODE_ENV` | `development` | `production` |
| `AUTH_REQUIRED` | `false` (or `true` when testing auth) | **`true`** |
| `EVERYONE_PRO` | **`true`** (dev stage only) | **`false`** |
| `RUN_MIGRATIONS_ON_BOOT` | `true` | **`false`** (run `dist/db/migrate.js` pre-deploy) |
| `BETTER_AUTH_SECRET` | Dev placeholder | **`>=32` random bytes** |
| `BETTER_AUTH_URL` | `http://localhost:8000` | Public HTTPS API URL |
| `VALKEY_URL` | Optional / Docker `valkey` | **Required** |
| `PHOTO_STORAGE` | `s3` (RustFS) or `disk` | `s3` (Cloudflare R2) |
| `S3_BUCKET` | `ripe-photos` (7d expiry) | `ripe-photos` (**7d expiry**, meals only) |
| `S3_OTA_BUCKET` | `ripe-ota` (no expiry) | `ripe-ota` (**no expiry**) |
| `S3_PROGRESS_BUCKET` | `ripe-progress` (no expiry) | `ripe-progress` (**no expiry**, skin & body progress) |
| `RESEND_API_KEY` | Optional (logs OTP to stdout) | **Required** (fails closed if unset) |
| `TRUSTED_PROXY` | `none` | `cloudflare` |
| `AI_DAILY_GLOBAL_LIMIT` | Unset | **Set explicit daily cap** |
| `GEMINI_API_KEY` | Free/dev key (`server/.env`) | **Paid billing tier key** |
| Mobile API URL (`RIPE_API_URL`) | `http://localhost:8000` (`adb reverse`) | Prod HTTPS API domain |

> **Warning:** `server/src/env.ts` currently defaults `EVERYONE_PRO` to `true` when unset. Always set `EVERYONE_PRO=false` explicitly in production Coolify variables.

## CI/CD Workflows
- **Automatic PR/Push CI (`.github/workflows/ci.yml`):** `npm run typecheck`, `npm run lint`, `npm test`, `npm --prefix server test` (with Postgres 16 service).
- **Automatic Security CI (`.github/workflows/security.yml`):** Secret scanning (`gitleaks`) + `npm audit` (root & `server/`).
- **Manual E2E UI Matrix (`.github/workflows/e2e-ui-matrix.yml`):** Triggered via `workflow_dispatch` with optional flow IDs.
- **Note:** `app.config.ts` currently sets Android `usesCleartextTraffic: true` for local dev convenience; audit/disable for production release builds.

## Observability
- **Sentry:** Client (`EXPO_PUBLIC_SENTRY_DSN`) + Server (`SENTRY_DSN`, `SENTRY_TRACES_SAMPLE_RATE`).
- **PostHog:** Client + Server (`POSTHOG_API_KEY`), **strictly consent-gated** (`hasConsent` checks `X-PostHog-Distinct-Id`).
- **Health check:** `GET /health` returns `{ status, minAppVersion, everyonePro? }`; `MIN_APP_VERSION` forces outdated mobile clients to update.

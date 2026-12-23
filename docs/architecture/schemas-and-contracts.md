# Baseline Schemas & Contracts

> **Status:** Baseline (extracted directly from `server/src/db/schema.ts`, `server/src/app.ts`, `server/src/routes/*.ts`, and `lib/db/repositories/` on `2026-12-23`)
> **Single source of truth:** Always confirm exact types in [`shared/api.ts`](../../shared/api.ts), Zod bounds in [`server/src/routes/requestSchemas.ts`](../../server/src/routes/requestSchemas.ts), and DB columns in [`server/src/db/schema.ts`](../../server/src/db/schema.ts).

---

## 1. Error & Header Contract

- **Error envelope** (all non-2xx responses):
  ```json
  { "error": { "code": "<ApiErrorCode>", "message": "<human-readable>" } }
  ```
- **`ApiErrorCode` values (`shared/api.ts`):** `bad_request`, `unauthorized`, `forbidden`, `not_found`, `rate_limited`, `not_food`, `ai_unavailable`, `upstream_failed`, `internal`.
- **Standard headers (`server/src/app.ts` CORS allowlist):**
  - `Authorization: Bearer <token>` (Better Auth bearer session)
  - `X-App-Attest` / `X-Play-Integrity` (optional HMAC `v1.<ts>.<nonce>.<sigHex>` when `APP_ATTEST_SECRET` is set)
  - `X-PostHog-Distinct-Id`, `X-PostHog-Session-Id` (sent only when user opts in to telemetry)
  - Exposed response header: `set-auth-token`
- **Global middleware:** `compress`, PostHog request middleware (if enabled), CORS on `/v1/*` and `/api/auth/*`, Better Auth OTP/attempt rate limits, optional app-attestation check on `/v1/*` (exempt: `OPTIONS`, `/v1/webhooks/*`, `/v1/auth/oauth/start`, `/v1/auth/oauth/complete`) and key `/api/auth/*` routes.

---

## 2. Database Schema — PostgreSQL / Drizzle (17 Tables)

Defined in [`server/src/db/schema.ts`](../../server/src/db/schema.ts); squashed initial migration: [`server/drizzle/0000_init.sql`](../../server/drizzle/0000_init.sql).

### Better Auth Core (4 tables)
| Table | PK | Key Columns & Notes |
| --- | --- | --- |
| `user` | `id` (text) | `name`, `email` (unique), `email_verified`, `image`, `region` (default `'IN'`), timestamps |
| `session` | `id` (text) | `expires_at`, `token` (unique), `ip_address`, `user_agent`, `user_id` → `user.id` cascade (indexed) |
| `account` | `id` (text) | `account_id`, `provider_id`, `user_id` → `user.id` cascade (indexed), OAuth tokens/scope/password |
| `verification` | `id` (text) | `identifier` (indexed), `value`, `expires_at` (OTP & verification tokens) |

### Subscriptions, Sync & AI Quotas (5 tables)
| Table | PK | Key Columns & Notes |
| --- | --- | --- |
| `subscriptions` | `id` (uuid) | `user_id` → `user.id` cascade, `source` (`revenuecat\|stripe\|razorpay\|promo`), `external_id`, `product_id`, `status` (`trialing\|active\|grace\|expired\|canceled`), `expires_at`, `raw_payload` (jsonb). Unique `(user_id, source)`; index `(status, expires_at)`. |
| `user_sync_state` | `user_id` (text) | FK → `user.id` cascade. Jsonb blobs: `profile`, `meal_logs`, `workout_logs`, `bodyweight_logs`, `meal_plan`, `workout_plan`, `settings`, `updated_at`. |
| `ai_usage_ledger` | `id` (uuid) | `user_id` → `user.id` set null, `endpoint`, `model`, `input_tokens`, `output_tokens`, `thinking_tokens`, `created_at`. Index `(user_id, created_at)`. |
| `quota_usage` | `key` (text) | `user_id` → `user.id` cascade (indexed), `count`, `updated_at`. Durable quota counter backup. |
| `quota_tombstones` | `email_hash` (text) | HMAC-SHA256 email digest (no plaintext email), `lifetime_used`, `tier3_day_key`, `tier3_day_used`, `first_seen_at`, `updated_at`. Prevents delete+re-signup free-tier resets. |

### Shared Food, Cache, Photos & Accuracy Logs (6 tables)
| Table | PK | Key Columns & Notes |
| --- | --- | --- |
| `lookup_cache` | `key` (text) | `value` (jsonb), `created_at`. Shared barcode/food/recipe/decomposition cache. |
| `food_requests` | `id` (uuid) | `name`, `note`, `created_at` (indexed). Missing foods requested by users. |
| `photos` | `id` (uuid) | `user_id` → `user.id` set null (indexed), `storage_key` (S3/R2 key when `PHOTO_STORAGE=s3`), `content_type`, `bytes`, `created_at`. |
| `photo_blobs` | `photo_id` (uuid) | FK → `photos.id` cascade, `data` (`bytea`). Used only when `PHOTO_STORAGE=db`. |
| `meal_corrections` | `id` (uuid) | `photo_id`, `original` (jsonb), `correction` (text), `result` (jsonb), `method` (`rules\|model`), `created_at` (indexed). Accuracy feedback log. |
| `food_reports` | `id` (uuid) | `food_source`, `food_id`, `food_name`, `issue`, `note`, `created_at` (indexed). User-reported food errors. |

### Family (2 tables)
| Table | PK | Key Columns & Notes |
| --- | --- | --- |
| `families` | `id` (uuid) | `name`, `invite_code` (unique), `created_at`. |
| `family_members` | `user_id` (text) | FK → `user.id` cascade; `family_id` → `families.id` cascade (indexed), `role`, `display_name`, `is_cook`, `share_status`, `status` (jsonb), `status_updated_at`, `prep` (jsonb), `joined_at`. |

---

## 3. HTTP Route Inventory

Auth key: `public` (no session needed), `optional` (enforced only when `AUTH_REQUIRED=true`, default `true` in prod), `strict` (always requires signed-in user), `pro` (requires paid entitlement unless `EVERYONE_PRO=true`), `webhook` (provider signature verified).

### Health & Legal (`app.ts`, `routes/legal.ts`)
| Method | Path | Auth | Notes |
| --- | --- | --- | --- |
| GET | `/health` | public | Checks Postgres (`SELECT 1`, 5s cached); returns `{ status, minAppVersion, everyonePro? }` |
| GET | `/{legalPage}` | public | Static HTML legal pages (`Cache-Control: public, max-age=3600`) |

### Better Auth (`src/auth/auth.ts`, mounted at `/api/auth/*`)
Managed by Better Auth (`bearer` + `emailOTP` plugins + Apple/Google social providers). Rate-limited: `/api/auth/email-otp/send-verification-otp` (`authOtpIpLimit` 30/hr, `authOtpEmailLimit` 5/hr), `/api/auth/sign-in/*` & `/api/auth/email-otp/*` (`authAttemptLimit` 30/hr).

### Auth, Sync & Direct Photo Upload (`routes/authAndSync.ts`)
| Method | Path | Auth | Rate Limit / Notes |
| --- | --- | --- | --- |
| GET | `/v1/auth/providers` | public | Configured OAuth/OTP providers |
| POST | `/v1/auth/oauth/link-ticket` | session | `authAttemptLimit`; ticket for linking provider |
| GET | `/v1/auth/oauth/start` | public | Attestation-exempt; starts OAuth flow |
| GET | `/v1/auth/oauth/complete` | public | Attestation-exempt; finishes OAuth redirect |
| POST | `/v1/auth/oauth/exchange` | public | `authAttemptLimit`; exchanges handoff code |
| POST | `/v1/auth/sessions/revoke-others` | session | `authAttemptLimit` |
| GET | `/v1/me` | session | User profile, entitlement, quota snapshot |
| DELETE | `/v1/me` | session | Deletes account + writes `quota_tombstones` |
| GET | `/v1/sync/state` | session | Returns `user_sync_state` row |
| PUT | `/v1/sync/state` | session | Upserts `user_sync_state` blobs |
| POST | `/v1/photos/presign` | session | Issues presigned S3/R2 PUT URL (requires `PHOTO_STORAGE=s3`) |

### Billing & Webhooks (`routes/billingRoutes.ts`)
| Method | Path | Auth | Notes |
| --- | --- | --- | --- |
| GET | `/v1/billing/config` | optional | Regional pricing/SKUs + entitlement if signed in |
| POST | `/v1/billing/checkout` | session | Creates Stripe / Razorpay checkout session |
| POST | `/v1/billing/sync` | session | Syncs RevenueCat entitlement |
| POST | `/v1/me/region` | session | Updates 2-letter ISO region (server-side quota day key) |
| POST | `/v1/webhooks/revenuecat` | webhook | Auth header secret; attestation-exempt |
| POST | `/v1/webhooks/stripe` | webhook | HMAC `t,v1` signature (300s skew check); attestation-exempt |
| POST | `/v1/webhooks/razorpay` | webhook | HMAC-SHA256 hex signature; attestation-exempt |

### Meal Analysis, Foods & Photos (`routes/mealRoutes.ts`)
| Method | Path | Auth | Limit / AI | Notes |
| --- | --- | --- | --- | --- |
| POST | `/v1/analyze/photo` | optional | `beforeAiCall` + `bodyLimit` (12 MB + 64 KB) | Multipart image; `?ephemeral=1` skips saving photo |
| POST | `/v1/analyze/menu` | strict + pro | `beforeAiCall` + `bodyLimit` | Restaurant menu photo scan |
| POST | `/v1/analyze/photo/check-hash` | optional | `planLimit` | SHA-256 / dHash dedupe lookup |
| POST | `/v1/analyze/photo-key` | optional | `beforeAiCall` | Analyze previously uploaded S3/R2 `photoId` |
| POST | `/v1/analyze/text` | optional | `beforeAiCall` when `allowModel !== false` | Meal text parsing |
| POST | `/v1/analyze/correct` | optional | `beforeAiCall` | Rules-first, then model; logs to `meal_corrections` |
| POST | `/v1/analyze/label` | optional | deterministic / catalog | Re-resolve meal as alternative |
| POST | `/v1/foods/requests` | optional | `foodRequestLimit` (30/day/IP) | Inserts into `food_requests` (`204`) |
| POST | `/v1/foods/reports` | optional | `foodReportLimit` (50/day/IP) | Inserts into `food_reports` (`204`) |
| GET | `/v1/foods/barcode/:code` | public | cached (24h `Cache-Control`) | Open Food Facts lookup |
| GET | `/v1/photos/:id` | optional (owner-scoped) | immutable cache | Serves stored meal photo |

### Plans & Recipes (`routes/planRoutes.ts`)
| Method | Path | Auth | Limit / AI | Notes |
| --- | --- | --- | --- | --- |
| POST | `/v1/plans/meal` | public | `planLimit` (60/hr/IP), deterministic | 1- or 7-day plan |
| POST | `/v1/plans/meal/feasibility` | public | `planLimit`, deterministic | Checks constraint feasibility |
| POST | `/v1/plans/meal/swap` | public | deterministic (no limit) | Alternative meals for a slot |
| POST | `/v1/plans/meal/recipe` | optional | `beforeAiCall` (on cache/library miss) | Prebuilt library → cache → Gemini |
| POST | `/v1/plans/prep/batch` | optional (pro if signed in) | `beforeAiCall` | Batch prep timeline |
| POST | `/v1/recipes/craving` | optional (model gated by pro) | `beforeAiCall` | Craving recipe generator |
| POST | `/v1/recipes/import-url` | optional (model gated by pro) | `beforeAiCall` + SSRF-safe `publicFetch` | External recipe import |
| POST | `/v1/recipes/rate` | optional | `recipeRateLimit` (20/day/IP) | Promotes community-verified at >=3 ratings avg >=4.0 |
| POST | `/v1/plans/constraints/parse` | optional | deterministic-first → `beforeAiCall` | Cached; falls back to parser on error |
| POST | `/v1/plans/workout` | public | `planLimit`, deterministic | Deterministic workout generator |

### Coaching, Voice & Product Checks (`routes/coachingRoutes.ts`)
| Method | Path | Auth | Limit / AI | Notes |
| --- | --- | --- | --- | --- |
| POST | `/v1/workout/voice/parse` | optional | deterministic-first → `beforeAiCall` | Cached; parses gym transcript |
| POST | `/v1/workouts/progression` | public | `planLimit`, deterministic | Double progression + deload |
| POST | `/v1/coach/ask` | optional (free tier gets template) | templates-first → `beforeAiCall` | `coachTemplates.ts` before Gemini |
| POST | `/v1/nutrition/recalibrate` | public (reads sync if signed in) | `planLimit`, deterministic | Adaptive TDEE check-in |
| POST | `/v1/body/recalibrate` | public | `planLimit`, deterministic | Look/tape recalibration |
| POST | `/v1/nutrition/checkin/narrate` | optional (pro if signed in) | `beforeAiCall` | Check-in narrative summary |
| POST | `/v1/products/check` | optional | `planLimit` + `beforeAiCall` | Packaged product verdict |
| POST | `/v1/products/swaps` | optional | `beforeAiCall` | Healthier product swaps |

### Family (`routes/family.ts`)
All routes require a signed-in user:
`GET /v1/family`, `POST /v1/family`, `POST /v1/family/join`, `PATCH /v1/family/me`, `POST /v1/family/leave`, `DELETE /v1/family/members/:userId`, `POST /v1/family/invite/rotate`, `PUT /v1/family/me/status`, `PUT /v1/family/me/prep`, `GET /v1/family/prep`.

> **Note:** Several routes marked `optional` call `requireAuth(c)` which enforces auth only when `AUTH_REQUIRED=true` (default `true` in production, `false` in dev). In production, assume all `requireAuth(c)` routes require a valid Bearer token.

---

## 4. Client Local Persistence — MMKV Repositories (`lib/db/repositories/`)

All local reads/writes go through repository wrappers over `lib/storage/mmkv.ts` (never call MMKV directly from UI). Repositories:
`bodyweightRepository`, `dayTargetRepository`, `festivalRepository`, `foodShortcutsRepository`, `mealPlanRepository`, `mealRepository`, `milestoneRepository`, `momentsRepository`, `planLogRepository`, `portionRepository`, `profileRepository`, `progressPhotoRepository`, `recipeRepository`, `settingsRepository`, `skippedDaysRepository`, `textMealQueueRepository`, `workoutPlanRepository`, `workoutSessionRepository` (+ `mealRestore.ts`).

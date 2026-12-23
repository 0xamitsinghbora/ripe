# Ripe Issue Tracker

Central tracker for QA and E2E issues. Each issue has its own file (`issue-XXXX.md`).

- **Last updated:** 2026-12-23
- **Open:** 34 (`P0`: 3, `P1`: 12, `P2`: 13, `P3`: 6) · **Deferred:** 0

## P0

| ID | Priority | Status | Persona | Issue |
| --- | --- | --- | --- | --- |
| [ISSUE-0108](./issue-0108.md) | **P0** | `open` | All (behind LB/proxy) | `TRUSTED_PROXY=none` default collapses all users into one rate-limit bucket (30 AI / 60 plan reqs/hr total) |
| [ISSUE-0109](./issue-0109.md) | **P0** | `open` | All | Synchronous `generateMealPlan` & `/swap` freeze Node event loop (up to 7 s at c=25; 7d veg 1.54 s; `/health` HOL 8.7 s) |
| [ISSUE-0115](./issue-0115.md) | **P0** | `open` | Photo users (S3/RustFS) | S3 presigned PUT URLs fail with HTTP `400 BadDigest` (30/30 failed, 191 orphan `photos` rows) |

## P1

| ID | Priority | Status | Persona | Issue |
| --- | --- | --- | --- | --- |
| [ISSUE-0110](./issue-0110.md) | **P1** | `open` | All | Valkey `maxmemory 256mb` + `noeviction` fails all writes once full (breaks distributed limits/OAuth) |
| [ISSUE-0111](./issue-0111.md) | **P1** | `open` | Signed-in users | Uncached Better Auth sessions hit Postgres on every request (`DATABASE_POOL_MAX=10`, no PgBouncer) |
| [ISSUE-0112](./issue-0112.md) | **P1** | `open` | Production / AI users | `EVERYONE_PRO=true` default + unset `AI_DAILY_GLOBAL_LIMIT` leaves Gemini spend/quota uncapped |
| [ISSUE-0113](./issue-0113.md) | **P1** | `open` | Photo users / Ops | High per-worker RSS (`~291–541 MB`) from 49.7 MB recipe JSON and in-memory 12 MB photo uploads |
| [ISSUE-0116](./issue-0116.md) | **P1** | `open` | Meal-plan users | Swap filter chips `quicker` and `no_cook` burn 208–277 ms synchronously and return 0 alternatives |
| [ISSUE-0117](./issue-0117.md) | **P1** | `open` | Production / Ops | Production Hono `logger()` saturates stdout (86,305 lines) and caps `/health` at 517–1,065 RPS |
| [ISSUE-0118](./issue-0118.md) | **P1** | `open` | Barcode scanners | Barcode 404 misses are never cached (OpenFoodFacts round-trip 319–3,110 ms per miss) |
| [ISSUE-0119](./issue-0119.md) | **P1** | `open` | Day 100–1,000+ users | Monolithic `meals`/`meal_items` MMKV arrays & 10+ unshared hooks (120 ms write / 151 ms mount in V8) |
| [ISSUE-0120](./issue-0120.md) | **P1** | `open` | Signed-in Day 1,000 users | Full-blob sync (6.38 MB), no `bodyLimit`, PG JSONB 300–727 ms writes, and 6.38 MB echo response |
| [ISSUE-0121](./issue-0121.md) | **P1** | `open` | Consistent lifters | Unvirtualized `WorkoutHistoryScreen` + O(N² log N) `workoutHighlight()` (38.3 ms V8 at 1k plateau sessions) |
| [ISSUE-0134](./issue-0134.md) | **P1** | `open` | Dev / QA (Windows) | `scripts/build/android-release.ts` fails with `EINVAL` spawning `gradlew.bat` on Windows Node 26 |
| [ISSUE-0135](./issue-0135.md) | **P1** | `open` | Female – Day 21 (Luteal) | Luteal phase macro split (`+15 g carbs · +4 g fat`) ignored on Today tab (`+25 g carbs, +0 g fat`) |

## P2

| ID | Priority | Status | Persona | Issue |
| --- | --- | --- | --- | --- |
| [ISSUE-0114](./issue-0114.md) | **P2** | `open` | Text-log users | Lazy `semanticVector` index builds synchronously (`355 ms`, `+42 MB`) and scans linearly (`3.23 ms/query`) |
| [ISSUE-0122](./issue-0122.md) | **P2** | `open` | Android users | Inactive Android tabs stay mounted (`Views: 910` across all 4 tabs; PSS 183 → 273 MB) |
| [ISSUE-0123](./issue-0123.md) | **P2** | `open` | Rate-limited users | Client misreports HTTP `429 rate_limited` as `"You're offline"` |
| [ISSUE-0124](./issue-0124.md) | **P2** | `open` | Devs / CI / Ops | Docker `chown -R node:node /app/server` takes 69.4 s & duplicates 325 MB layer (1.1 GB × 2 images) |
| [ISSUE-0125](./issue-0125.md) | **P2** | `open` | Long-term users | `Math.min/max(...arr)` spread hazards on growing arrays (`useCheckIn`, charts, `Sparkline`) |
| [ISSUE-0126](./issue-0126.md) | **P2** | `open` | Day 365–1,000+ users | Unbounded per-day MMKV keys + repeated `getAllKeys()` scans (2,006 keys by Day 1,000) |
| [ISSUE-0127](./issue-0127.md) | **P2** | `open` | Concurrent traffic | Single-core saturation on `/v1/analyze/text` (222 RPS cap, p99 8.35 s) & mixed traffic (p99 11.6 s) |
| [ISSUE-0128](./issue-0128.md) | **P2** | `open` | Day 365–1,000+ users | Duplicated `nutrientsPer100g` bloat (3.68 MB = 58% of sync) & uncached `useMealDayBuckets` (36.5 ms V8) |
| [ISSUE-0133](./issue-0133.md) | **P2** | `in_progress` | Skin-concern users | Skin Sense integration (Phase 1: routine tracker, reaction step-down, INCI scanner, `(skin)` hub + You/Today cards) |
| [ISSUE-0136](./issue-0136.md) | **P2** | `open` | Male – Day 1 (720p) | `TapeSheet` clips `HOW TO MEASURE` guide and hides Hips instructions behind `Save` |
| [ISSUE-0137](./issue-0137.md) | **P2** | `open` | Male – Day 1 | Meal Swap sheet header shows unscaled base calories instead of scaled day portion |
| [ISSUE-0138](./issue-0138.md) | **P2** | `open` | Male – Day 1 Onboarding | Recomposition reveal shows conflicting pace (`0.5 kg/wk`) and timeline (`7–12 months` for 3 kg) |
| [ISSUE-0139](./issue-0139.md) | **P2** | `open` | Female – Day 1 (Sensitive) | Sensitive skin routine with no actives still shows `"Pause the newest active"` reaction card |

## P3

| ID | Priority | Status | Persona | Issue |
| --- | --- | --- | --- | --- |
| [ISSUE-0129](./issue-0129.md) | **P3** | `open` | Label-scan users | `POST /v1/analyze/label` searches FDC on raw 120-char paragraphs (26.64 ms vs 3.96 ms, 6.7× slower) |
| [ISSUE-0130](./issue-0130.md) | **P3** | `open` | Mobile users | Legacy `.runOnJS(true)` gesture calls under New Arch / Reanimated 4 (`index.tsx`, `Slider.tsx`) |
| [ISSUE-0131](./issue-0131.md) | **P3** | `open` | Mobile users | `Food` tab is heaviest screen during scroll & switching (15.38% jank, p99 200 ms, 21 slow UI threads) |
| [ISSUE-0132](./issue-0132.md) | **P3** | `open` | Indian veg budget users | 7-day veg + budget meal solver exhausts retries & still misses budget (`plan_quality_miss`) |
| [ISSUE-0140](./issue-0140.md) | **P3** | `open` | Male – Day 1 | Skin Sense `"Check an ingredient list"` subtitle shows `"maternity cautions"` to male users |
| [ISSUE-0141](./issue-0141.md) | **P3** | `open` | Female – Day 15 | Today quick-log pill reads `"Period · Day 15"` during non-period cycle phases |

## Deferred

| ID | Priority | Status | Persona | Issue |
| --- | --- | --- | --- | --- |

## Status Legend

- `open` — confirmed, not yet fixed
- `in_progress` — actively being worked on
- `fixed` — merged & verified
- `wontfix` — intentional / deferred

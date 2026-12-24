# High-Level Design (HLD) — Fitness OS Ep 1 Parity

> **Status:** `Approved`
> **Requirements Spec:** [requirements.md](./requirements.md)
> **Issue(s):** `TBD`
> **Owner:** `TBD` · **Created:** `2026-12-25` · **Last Updated:** `2026-12-25`

---

## 1. Context & Scope

- **Summary:** Extends Ripe's existing local-first architecture (MMKV + pure TS `shared/` engines + Hono/Drizzle `user_sync_state`) to achieve full parity with Fitness OS Episode 1 (**FR-1 through FR-12**). Zero new server endpoints, zero new npm dependencies, and zero Gemini API calls are introduced.
- **Non-goals:**
  - iOS HealthKit integration (tracked separately).
  - Server-side lab PDF parsing / AI biomarker interpretation.
  - Modifying the calorie/macro calculation formulas or adaptive TDEE engine.
  - Google Sheets bi-directional sync.

---

## 2. System Architecture & Component Boundaries

All additions follow Ripe's strict bottom-up import boundaries (`shared/` → `server/` → `lib/` → `components/` + `app/`):

```mermaid
flowchart LR
    UI["Screens & Components<br/>(targets, tape, health, progress,<br/>weekly-summary, health-markers)"] --> Lib["Client Logic & Repos<br/>(lib/progress/, lib/body/, lib/health/,<br/>lib/db/repositories/)"]
    Lib --> Shared["Pure Shared Domain & Rollups<br/>(shared/domain.ts, shared/api.ts,<br/>shared/progress/weeklySummary.ts)"]
    Lib --> MMKV[("MMKV Local Storage<br/>daily_inputs_YYYY-MM,<br/>health_markers, profile")]
    HC["Android Health Connect<br/>(Steps, SleepSession)"] --> Lib
    Lib --> SyncAPI["Existing Sync Route<br/>GET/PUT /v1/sync/state"]
    SyncAPI --> DB[("PostgreSQL<br/>user_sync_state<br/>(+2 nullable jsonb cols)")]
```

| Component / Folder | Responsibility | Allowed Dependencies | Forbidden Dependencies |
| --- | --- | --- | --- |
| `shared/domain.ts`, `shared/api.ts`, `shared/progress/` | Domain types (`DailyInputEntry`, `HealthMarkerEntry`, `HealthMarkerKey`, `HealthGoalFocus`, optional `upperWaist`/`lowerWaist` on `TapeEntry`), validation bounds, pure 52-week rollup & summary math | None (pure TS) | React, RN, Expo, Node built-ins |
| `server/src/db/schema.ts`, `server/src/routes/authAndSync.ts`, `server/src/routes/requestSchemas.ts` | Two additive nullable JSONB columns (`daily_inputs`, `health_markers`) on `user_sync_state` + bounded Zod schemas | `shared/`, Drizzle, Zod | `app/`, `components/`, `lib/` |
| `lib/db/repositories/` | `dailyInputsRepository.ts` (monthly MMKV buckets `daily_inputs_YYYY-MM`), `healthMarkerRepository.ts` (`health_markers`), minor updates to `profileRepository.ts` | `shared/`, `lib/storage/mmkv.ts` | JSX, `server/` |
| `lib/health/healthConnect.ts` | Add `sleep` kind (`read:SleepSession`) + persist historical daily `steps` and `sleepHours` into `dailyInputsRepository` | `react-native-health-connect`, `lib/db/repositories/` | Direct UI imports |
| `lib/sync/syncPayload.ts` | Include `daily_inputs_*` (via prefix) and `health_markers` in sync payload, section hash diffing, and sign-out cleanup | `shared/`, `lib/storage/types.ts` | JSX, `server/` |
| `lib/progress/`, `lib/body/` | Hooks bridging MMKV repos to the pure `shared/progress/weeklySummary.ts` rollup and upper/lower waist formatting | `shared/`, `lib/db/repositories/` | JSX |
| `components/` & `app/` | Thin UI for step/sleep targets, daily input sheet, upper/lower waist tape, health markers screen, and 52-week summary screen | `lib/`, `components/ui/`, `lib/ui/` tokens | Business logic, direct MMKV, raw `fetch` |

---

## 3. Data Flow

### Online & Offline Write Flow
1. **Local write first (instant, offline-safe):**
   - User edits Steps/Sleep target → `profileRepository.updateProfileData` (writes `profile` in MMKV).
   - User logs daily `steps` / `sleepHours` / `stress` → `dailyInputsRepository.upsertDailyInput(dayKey, patch)` (writes only the affected `daily_inputs_YYYY-MM` bucket).
   - User records tape (`waist`, `upperWaist`, `lowerWaist`, `neck`, `hip`) → `profileRepository.addMeasurement` (keeps existing `recalibrateBody` online call with offline fallback).
   - User logs blood/cardio reading → `healthMarkerRepository.addHealthMarker(...)` (writes `health_markers` array in MMKV).
2. **Android Health Connect sync flow:**
   - On foreground / manual sync, `healthConnect.ts` reads `Steps` and (if enabled) `SleepSession` aggregated per local waking day for the last 30 days (first connect) or since `lastDailySyncAt`.
   - Upserts into `dailyInputsRepository` **only** where no `"manual"` value exists for that field & day (manual edits always win).
3. **Background cloud sync flow:**
   - Existing `autoSyncController` detects changed section hashes via `syncPayload.ts`.
   - Sends `PUT /v1/sync/state` through `lib/api/client.ts` with authenticated session bearer token.
   - Server validates strictly with Zod (size bounds, key formats, physiological ranges) and persists to `user_sync_state` scoped by `ctx.user.id`.
4. **Read & 52-week rollup flow (pure local):**
   - `useWeeklySummary(weeksBack = 52)` gathers `meals`, `weighIns`, `workoutHistory`, `dailyInputs` buckets for the date span, `profile.measurements`, and `profile.targets`.
   - Calls pure `buildWeeklySummary(...)` in `shared/progress/weeklySummary.ts` to produce:
     - Top summary card (`startingWeightKg`, `nowWeeklyAvgWeightKg`, `weightDeltaKg`, `upperWaist: { start, now, change }`, `lowerWaist: { start, now, change }`).
     - Up to 52 weekly rows (`weekNumber`, `start`, `end`, `avgWeightKg`, `avgCalories`, `avgProtein`, `avgSteps`, `avgSleepHours`, `avgStress`, `workouts`, `upperWaistCm`, `lowerWaistCm`).

---

## 4. Scalability & Bottlenecks (Target: 100k MAU)

- **Expected traffic & burst profile:** Zero new HTTP routes. Existing `PUT /v1/sync/state` payload grows modestly (`dailyInputs` is ~300–500 bytes/month per user, `< 6 KB/year`; `healthMarkers` is typically `< 2 KB`).
- **Database load:** Two nullable `jsonb` columns on the existing `user_sync_state` row keyed by `user_id` PK — zero new joins, zero new indexes required.
- **Caching & deduplication:** `syncPayload.ts` already computes per-section FNV-1a hashes, so untouched `dailyInputs` / `healthMarkers` are skipped on unchanged syncs. Client 52-week rollup runs inside `useMemo` keyed on repo versions.
- **AI cost & latency:** `0` Gemini tokens, `0` AI latency.
- **Storage & bandwidth:** Monthly MMKV bucketing (`daily_inputs_YYYY-MM`) mirrors `hydration_log_YYYY-MM` and `plan_log_YYYY-MM` so daily writes only rewrite ~31 entries instead of multi-year history.
- **Known bottlenecks & mitigations:**
  1. *Health Connect 30-day backfill latency on Android:* Aggregate/read in bounded chunks off the render path with `AppState` debounce; never block screen transitions.
  2. *52-week summary JS computation on low-end Android:* Single O(N) pass bucketing meals/workouts/weigh-ins/daily inputs by `weekStart` (no nested O(52 × N) scans); virtualized `FlatList` for rows.
  3. *Sync payload growth after multi-year usage:* Sync only the latest `24` monthly buckets (~2 years) in `dailyInputs` on the hot payload or enforce a hard Zod cap (`max 36` month keys, `max 31` days/month, `max 1000` health marker entries).

---

## 5. Dev vs. Prod Pipeline & Rollout Plan

- **Dev environment:** Local Docker Postgres (`npm run db:up`), `RUN_MIGRATIONS_ON_BOOT=true`, test on local Android emulator/USB device via ADB (`adb exec-out screencap`).
- **Prod environment:** Coolify on Hetzner VPS; run `node dist/db/migrate.js` pre-deploy with `RUN_MIGRATIONS_ON_BOOT=false`. Production `AUTH_REQUIRED=true`, `EVERYONE_PRO=false`.
- **Feature flag / migration strategy:**
  - All schema changes are **100% additive and nullable** (`daily_inputs jsonb`, `health_markers jsonb` on `user_sync_state`; optional fields on `ProfileData` and `TapeEntry`).
  - Older app binaries safely ignore unknown JSON fields and never crash; newer app binaries handle `null`/`undefined` seamlessly.
- **Rollback plan:** Revert mobile OTA update or app release; leave nullable DB columns in place (zero data loss, zero destructive rollback).

---

## 6. Trade-Offs Considered

| Option | Pros | Cons | Decision |
| --- | --- | --- | --- |
| **A: Put `dailyInputs` & `healthMarkers` in `user_sync_state.settings`** | Zero Drizzle migration | Bloats `settings` hash; couples unrelated settings writes with daily step/sleep writes; weaker validation isolation | **Rejected** |
| **B: Two additive nullable JSONB columns on `user_sync_state`** | Independent section hash syncing, explicit Zod validation, matches existing `bodyweightLogs` pattern, minimal migration | One small additive migration (`0001_*.sql`) | **Chosen** |
| **C: Normalized SQL tables for `daily_inputs` & `health_markers`** | Fine-grained SQL querying | Overkill for local-first sync model; diverges from rest of Ripe's sync architecture | **Rejected** |
| **D: Single `daily_inputs` MMKV array vs. monthly `daily_inputs_YYYY-MM` buckets** | Single key is simpler to read | Rewrite cost grows linearly over years; diverges from `hydration_log_YYYY-MM` and `plan_log_YYYY-MM` | **Chosen: monthly buckets** |
| **E: Replace `waist` with `upperWaist` + `lowerWaist`** | Cleaner model | Breaks existing Navy body-fat formula, onboarding trouser estimate, and legacy `TapeEntry` history | **Rejected: keep `waist` and add optional `upperWaist` + `lowerWaist`** |

---

## 7. Architecture Decision Records (ADRs)

### ADR-001: Keep Existing `waist` Canonical for Body-Fat Math; Add Optional `upperWaist` & `lowerWaist`
- **Context:** `shared/body/assessBody.ts` and `shared/nutrition/estimateBodyFatPercentage.ts` rely on a single `waist` measurement (at navel). Fitness OS Ep 1 tracks both upper and lower waist in the Progress sheet.
- **Decision:** Keep `waist` required on `TapeEntry` for backwards compatibility and Navy BF% math. Add optional `upperWaist?: number` and `lowerWaist?: number` (in cm) on `TapeEntry`. In UI, offer Upper & Lower waist inputs alongside Neck/Hip; display `—` when not yet recorded.
- **Consequences:** Zero regression on existing body-fat assessment or saved user profiles; clean start/now/change tracking going forward.

### ADR-002: Manual Edits Always Beat Health Connect Sync Per Field & Day
- **Context:** Health Connect sleep or step counts can be missing, delayed, or inaccurate (e.g., phone left on desk or nap missed).
- **Decision:** Store per-field provenance (`stepsSource?: "manual" | "health_connect"`, `sleepSource?: "manual" | "health_connect"`). Health Connect sync skips updating a field on any day where source is `"manual"`.
- **Consequences:** Users trust edits won't be overwritten on the next foreground sync.

### ADR-003: Pure Single-Pass O(N) 52-Week Rollup in `shared/progress/weeklySummary.ts`
- **Context:** Computing 52 weekly rows from meals, weigh-ins, workouts, daily inputs, and tape entries must stay instant on mid-range Android devices and be directly unit-testable with `tsx --test`.
- **Decision:** Implement `buildWeeklySummary` in `shared/progress/` with zero RN/Expo imports using a single pass over each input collection into a `Map<weekStart, accumulator>`.
- **Consequences:** Shared contract reusable for future CSV export or web/server analytics, easy golden unit testing, predictable O(N) performance.

---

## 8. Security & Verification Strategy

- **Threat model notes:**
  - *Cross-user IDOR:* Mitigated by `userId` scoping in existing `authAndSync.ts`.
  - *Oversized / malformed sync payload:* Mitigated by strict Zod bounds on `dailyInputs` and `healthMarkers` in `requestSchemas.ts`.
  - *PII / medical telemetry leakage:* Analytics events emit only action names, metric keys, and boolean flags — never numeric lab values or notes.
  - *Health Connect permission creep:* `read:SleepSession` requested explicitly under its own switch; user can disconnect anytime.
- **Verification plan:**
  - Pure unit tests (`shared/progress/weeklySummary.test.ts`, `lib/db/repositories/dailyInputsRepository.test.ts`, `lib/db/repositories/healthMarkerRepository.test.ts`, `lib/body/measurements.test.ts`, `lib/sync/syncPayload.test.ts`).
  - Server sync integration test (`server/test/syncFitnessOs.test.ts`) verifying round-trip validation, size bounds, and cross-user isolation.
  - Local Android emulator/USB ADB screenshot check for all touched/new screens (light + dark mode, large font scale).
  - Full `npm run verify` gate.

---

## 9. Human Review Sign-Off

- **Reviewer:** User (chat approval) · **Date:** `2026-12-25` · **Decision:** `[x] Approved` · `[ ] Revise`

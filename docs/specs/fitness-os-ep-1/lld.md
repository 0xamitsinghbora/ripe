# Low-Level Design (LLD) — Fitness OS Ep 1 Parity

> **Status:** `Approved`
> **Requirements:** [requirements.md](./requirements.md) · **HLD:** [hld.md](./hld.md)
> **Issue(s):** `TBD`
> **Implementation Order:** `shared/` → `server/` → `lib/` → `components/` & `app/`

---

## 1. Exact File Plan

| Layer | Path | Action (`NEW` / `UPDATE`) | Purpose |
| --- | --- | --- | --- |
| `shared/` | `shared/domain.ts` | UPDATE | Add optional `upperWaist`, `lowerWaist` on `TapeEntry`; `stepsTarget`, `sleepTargetHours`, `healthGoalFocus` on `ProfileData`; add `DailyInputEntry`, `DailyInputMonth`, `HealthMarkerKey`, `HealthMarkerEntry`, `HealthGoalFocus`, and validation bound constants |
| `shared/` | `shared/api.ts` | UPDATE | Extend `SyncStatePayload` and `SyncStateResponse` with optional `dailyInputs` and `healthMarkers` |
| `shared/` | `shared/progress/weeklySummary.ts` | NEW | Pure O(N) single-pass 52-week summary & top KPI rollup (`buildWeeklySummary`) |
| `shared/` | `shared/progress/weeklySummary.test.ts` | NEW | Unit tests for empty state, partial weeks, waking-day rollover, missing inputs not coerced to 0, upper/lower waist start/now/change |
| `shared/` | `shared/progress/healthMarkers.ts` | NEW | Pure metadata catalog for blood & cardio markers (labels, units, physiological bounds, delta helper) |
| `shared/` | `shared/progress/healthMarkers.test.ts` | NEW | Unit tests for validation bounds, unit labels, and delta formatting |
| `server/` | `server/src/db/schema.ts` | UPDATE | Add nullable `dailyInputs: jsonb("daily_inputs")` and `healthMarkers: jsonb("health_markers")` on `userSyncState` |
| `server/` | `server/drizzle/0001_fitness_os_sync.sql` | NEW | Generated via `npm --prefix server run db:generate` (additive only) |
| `server/` | `server/src/routes/requestSchemas.ts` | UPDATE | Add bounded Zod schemas for `dailyInputs` and `healthMarkers` on sync PUT |
| `server/` | `server/src/routes/authAndSync.ts` | UPDATE | Read/write `dailyInputs` and `healthMarkers` inside existing `GET/PUT /v1/sync/state` |
| `server/` | `server/test/syncFitnessOs.test.ts` | NEW | Integration tests for validation bounds, null safety, round-trip persistence, and cross-user isolation |
| `lib/` | `lib/db/repositories/dailyInputsRepository.ts` | NEW | Monthly MMKV bucket store (`daily_inputs_YYYY-MM`) with `getDailyInput`, `upsertDailyInput`, `upsertHealthConnectDay`, `getDailyInputsRange`, `listDailyInputMonths`, `useDailyInput` |
| `lib/` | `lib/db/repositories/dailyInputsRepository.test.ts` | NEW | Unit tests for manual-over-Health-Connect precedence, corrupt JSON recovery, month bucketing |
| `lib/` | `lib/db/repositories/healthMarkerRepository.ts` | NEW | MMKV store (`health_markers`) with `getHealthMarkers`, `addHealthMarker`, `removeHealthMarker`, `useHealthMarkers` |
| `lib/` | `lib/db/repositories/healthMarkerRepository.test.ts` | NEW | Unit tests for CRUD, physiological clamping, sorting, corrupt JSON recovery |
| `lib/` | `lib/body/measurements.ts` | UPDATE | Support `"upperWaist"` and `"lowerWaist"` in `tapeChange`, labels, and `waistSiteSummary` (`start`, `now`, `change`) |
| `lib/` | `lib/body/measurements.test.ts` | NEW | Unit tests for legacy entries lacking upper/lower waist and cm/in conversion |
| `lib/` | `lib/health/healthConnect.ts` | UPDATE | Add `"sleep"` to `HealthKind` (`read:SleepSession`), read daily `Steps` + `SleepSession` aggregates into `dailyInputsRepository` (up to 30-day backfill on connect) |
| `lib/` | `lib/progress/useWeeklySummary.ts` | NEW | Hook connecting MMKV repos (`meals`, `weighIns`, `workoutHistory`, `dailyInputs`, `profile`) to `buildWeeklySummary` |
| `lib/` | `lib/sync/syncPayload.ts` | UPDATE | Add `daily_inputs_` bucket prefix and `health_markers` to sync payload serialization, restore, section hashing, and sign-out clearing |
| `lib/` | `lib/sync/syncPayload.test.ts` | UPDATE | Cover `dailyInputs` and `healthMarkers` serialize/restore/clear & hash-skip behavior |
| `lib/` | `lib/ui/screenTestId.ts` | UPDATE | Add test IDs for `home-weekly-summary` and `settings-health-markers` (if centralized) |
| `ui/` | `components/progress/DailyInputsSheet.tsx` | NEW | Modal sheet for logging/editing daily `steps`, `sleepHours`, and optional `stress` (1–5) |
| `ui/` | `components/progress/WeeklySummaryCard.tsx` | NEW | Top Fitness OS scorecard (Starting weight, Now weekly avg, Delta, Upper & Lower waist Start/Now/Change) |
| `ui/` | `components/progress/WeeklySummaryRow.tsx` | NEW | Memoized row for one week (Week #, dates, avg weight, kcal, protein, steps, sleep, workouts, upper/lower waist) |
| `ui/` | `components/body/HealthMarkerSheet.tsx` | NEW | Modal sheet for adding a blood or cardiovascular marker reading with bounds & unit label |
| `ui/` | `components/body/TapeFields.tsx` & `TapeSheet.tsx` | UPDATE | Add optional Upper Waist and Lower Waist inputs (keep Neck/Waist/Hip intact) |
| `ui/` | `app/app/(home)/weekly-summary.tsx` | NEW | Thin screen rendering the 52-week Progress Summary (`FlatList` + ascending/descending toggle) |
| `ui/` | `app/app/(settings)/health-markers.tsx` | NEW | Thin screen for blood & cardio output markers (latest, delta, line chart at `>= 2`, add button, medical disclaimer) |
| `ui/` | `app/app/(settings)/targets.tsx` | UPDATE | Add Daily Steps Target and Sleep Target steppers alongside Calories/Macros |
| `ui/` | `app/app/(settings)/goal.tsx` | UPDATE | Add optional Health-Marker Focus chip group (`healthGoalFocus`) |
| `ui/` | `app/app/(settings)/health.tsx` | UPDATE | Add `Sleep` opt-in toggle under "Ripe reads" |
| `ui/` | `app/app/(settings)/tape.tsx` | UPDATE | Show Upper & Lower waist rows (Start, Now, Change) when recorded or prompt to add |
| `ui/` | `app/app/(home)/progress.tsx` | UPDATE | Add list rows linking to **Weekly summary (52 weeks)**, **Daily inputs** quick sheet, and **Health markers** |
| `ui/` | `app/app/(home)/weekly-report.tsx` | UPDATE | Add subtle link/action to open full 52-week **Weekly summary** |
| `ui/` | `app/app/(settings)/_layout.tsx` | UPDATE | Register `health-markers` route title if declared in stack layout |
| `e2e/` | `.maestro/audit/` & `scripts/e2e/flowManifest.ts` | UPDATE | Add route coverage for `weekly-summary` and `health-markers` |

---

## 2. Shared Types & API Contracts (`shared/api.ts`, `shared/domain.ts`)

### Domain Additions (`shared/domain.ts`)
```ts
// Extend TapeEntry (strictly additive & backwards compatible)
export type TapeEntry = {
  at: number;
  neck: number;
  waist: number;
  hip: number;
  /** Optional upper waist circumference in cm (just below ribs / narrowest point). */
  upperWaist?: number;
  /** Optional lower waist circumference in cm (around/below navel). */
  lowerWaist?: number;
};

export const HEALTH_GOAL_FOCUSES = [
  "blood_sugar",
  "cholesterol",
  "vitamins",
  "blood_pressure",
  "fatty_liver",
  "pcos",
] as const;
export type HealthGoalFocus = (typeof HEALTH_GOAL_FOCUSES)[number];

// Extend ProfileData (all optional)
// stepsTarget?: number;        // 1_000 .. 50_000
// sleepTargetHours?: number;   // 4 .. 12 (0.5h step)
// healthGoalFocus?: HealthGoalFocus;

export type DailyInputSource = "manual" | "health_connect";

export type DailyInputEntry = {
  /** Local day key "YYYY-MM-DD" (respecting waking-day rollover). */
  day: string;
  steps?: number;
  stepsSource?: DailyInputSource;
  sleepHours?: number;
  sleepSource?: DailyInputSource;
  /** Optional subjective stress rating: 1 (calm) .. 5 (very high). */
  stress?: 1 | 2 | 3 | 4 | 5;
  updatedAt: number;
};

/** Keyed by "YYYY-MM-DD" inside a single monthly MMKV bucket (`daily_inputs_YYYY-MM`). */
export type DailyInputMonth = Record<string, DailyInputEntry>;

export const HEALTH_MARKER_KEYS = [
  "fasting_glucose",
  "hba1c",
  "total_cholesterol",
  "ldl",
  "hdl",
  "triglycerides",
  "vitamin_d",
  "vitamin_b12",
  "ferritin",
  "blood_pressure_systolic",
  "blood_pressure_diastolic",
  "resting_heart_rate",
  "vo2_max",
] as const;
export type HealthMarkerKey = (typeof HEALTH_MARKER_KEYS)[number];

export type HealthMarkerEntry = {
  id: string;
  key: HealthMarkerKey;
  value: number;
  unit: string;
  /** Epoch millis when measured/tested. */
  at: number;
  note?: string;
};
```

### Existing Endpoints Extended: `GET /v1/sync/state` & `PUT /v1/sync/state`
- **Auth:** `requireAuth` (unchanged)
- **Rate limit / quota:** Unchanged existing sync limit; `0` AI quota.
- **Request Zod schema additions (`server/src/routes/requestSchemas.ts`):**
  ```ts
  const dayKeySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
  const monthKeySchema = z.string().regex(/^\d{4}-\d{2}$/);

  const dailyInputEntrySchema = z.object({
    day: dayKeySchema,
    steps: z.number().int().min(0).max(150_000).optional(),
    stepsSource: z.enum(["manual", "health_connect"]).optional(),
    sleepHours: z.number().min(0).max(24).optional(),
    sleepSource: z.enum(["manual", "health_connect"]).optional(),
    stress: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]).optional(),
    updatedAt: z.number().int().nonnegative(),
  });

  export const dailyInputsSyncSchema = z
    .record(monthKeySchema, z.record(dayKeySchema, dailyInputEntrySchema))
    .refine((obj) => Object.keys(obj).length <= 36, "Too many daily input months")
    .refine(
      (obj) => Object.values(obj).every((m) => Object.keys(m).length <= 31),
      "Too many days in month bucket",
    );

  export const healthMarkerEntrySchema = z.object({
    id: z.string().min(1).max(64),
    key: z.enum(HEALTH_MARKER_KEYS),
    value: z.number().finite().min(0).max(10_000),
    unit: z.string().min(1).max(24),
    at: z.number().int().nonnegative(),
    note: z.string().max(240).optional(),
  });

  export const healthMarkersSyncSchema = z.array(healthMarkerEntrySchema).max(1000);
  ```
- **Response type (`shared/api.ts`):**
  ```ts
  // Added optional fields on SyncStatePayload & SyncStateResponse:
  dailyInputs?: Record<string, Record<string, DailyInputEntry>>;
  healthMarkers?: HealthMarkerEntry[];
  ```
- **Error codes returned** (standard `{ error: { code, message } }`):
  - `400 bad_request`: invalid month/day key, out-of-range steps/sleep/stress/marker value, or array cap exceeded.
  - `401 unauthorized`: missing/invalid session token.
  - `429 rate_limited`: existing sync rate limit.

---

## 3. Database & Local Persistence Changes

### PostgreSQL / Drizzle (`server/src/db/schema.ts`)
- **Table altered:** `user_sync_state`
  - Add `dailyInputs: jsonb("daily_inputs")` (nullable, default `NULL`)
  - Add `healthMarkers: jsonb("health_markers")` (nullable, default `NULL`)
- **Indexes & constraints:** None needed (primary key is `user_id`).
- **Migration safety:** Strictly **additive** (nullable columns, zero rewrite, zero data loss).
- **Migration command:** `npm --prefix server run db:generate` (commit generated SQL in `server/drizzle/`).

### Valkey Keys & TTLs
- None required. Existing sync rate-limit keys remain unchanged.

### Client MMKV Repositories (`lib/db/repositories/`)
- **`daily_inputs_YYYY-MM`** (prefix `DAILY_INPUTS_PREFIX = "daily_inputs_"`):
  - Value shape: `Record<string, DailyInputEntry>` keyed by `"YYYY-MM-DD"`.
  - Corrupt/missing fallback: `{}`.
  - Manual precedence rule: `upsertHealthConnectDay(day, patch)` sets `steps`/`sleepHours` only if existing field source is not `"manual"`.
  - Synced in `user_sync_state.dailyInputs` (latest 36 months max). Cleared on sign-out via prefix scan in `clearSyncedUserData`.
- **`health_markers`** (`HEALTH_MARKERS_KEY = "health_markers"`):
  - Value shape: `HealthMarkerEntry[]` (capped at `1000` most recent entries, sorted newest-first or sorted on read).
  - Corrupt/missing fallback: `[]`.
  - Synced in `user_sync_state.healthMarkers`. Cleared on sign-out in `clearSyncedUserData`.
- **`profile`** (existing):
  - Optional new keys (`stepsTarget`, `sleepTargetHours`, `healthGoalFocus`) inside `ProfileData`, and optional `upperWaist`/`lowerWaist` inside `TapeEntry`. Existing corrupt/missing fallback untouched.

---

## 4. Auth, Permissions & Entitlements

- **DB scoping:** `user_sync_state` queries remain strictly filtered by `eq(userSyncState.userId, user.id)`.
- **`AUTH_REQUIRED=false` (dev) vs. `true` (prod):** Unchanged existing sync behavior.
- **`EVERYONE_PRO=true` (dev) vs. `false` (prod):** Identical — all Fitness OS Ep 1 tracking is free for all users.
- **Android permissions:** Add `{ accessType: "read", recordType: "SleepSession" }` to `PERMISSIONS` and `KIND_PERMISSIONS.sleep` in `lib/health/healthConnect.ts`. Note: do **not** fail existing connected users if they haven't granted `SleepSession` yet; only read it when `can.has("read:SleepSession")` is true.

---

## 5. AI / Prompt Design

*Omitted — zero LLM/Gemini calls in this spec. All math and rollups are deterministic.*

---

## 6. Error Handling & Edge Cases

| Scenario | Expected Behavior | User-Facing Copy / Fallback |
| --- | --- | --- |
| Offline / server unreachable | Local MMKV writes succeed immediately; sync deferred | Existing offline indicator; no blocking error toast |
| Invalid sync payload (e.g., negative sleep, `> 1000` markers) | `400 bad_request` | Standard client error log; does not corrupt DB |
| Corrupt MMKV bucket JSON | `readJson` returns `{}` / `[]` cleanly | Screen renders empty state safely |
| Missing `upperWaist` / `lowerWaist` on older tape entries | Treated as `undefined` | Displayed as `—` (never guessed from `waist`) |
| Week with zero logged days for steps/sleep/calories | `avgSteps`/`avgSleepHours`/`avgCalories` = `undefined` | Displayed as `—` (never `0`) |
| Double-tap Save on `DailyInputsSheet` / `HealthMarkerSheet` | Guarded with `isSaving` flag + idempotent day key | One record written |
| Night-shift user (`dayRolloverMinutes > 0`) | Meals/workouts/weigh-ins/week boundaries use `dayOf(ms, rollover)` | Matches Home & Weekly Report waking day |
| Health Connect `SleepSession` spanning midnight | Assign session duration to the **wake-up** local day (`endTime`) | Matches standard sleep-tracking convention |
| User edits sleep manually after HC sync | Marks `sleepSource: "manual"` | Subsequent HC sync does not overwrite that day |
| Extreme input values | Clamped/validated via `shared/progress/healthMarkers.ts` bounds & `DailyInputsSheet` | Inline validation message under the input |

---

## 7. UI & Accessibility Notes

- **Tokens & primitives:** Use `Surface`, `ListSection`, `ListRow`, `ModalSheet`, `Stepper`, `Chip`, `SegmentedControl`, `LineChart`, `Text`, `EmptyState` from `components/ui/`. Colors strictly via `useColors()` and `useColorFamily()` (`water` for sleep, `train` for steps/workouts, `fiber` for waist/progress, `protein` for protein). No hex literals, no gradients, no `✦`, Plus Jakarta Sans only.
- **Weekly Summary layout (`weekly-summary.tsx`):**
  - Top `WeeklySummaryCard` with clear tabular numeric layout (`numeric` prop on `Text`): Starting Weight, Now (Weekly Avg), Delta, Upper Waist (Start / Now / Change), Lower Waist (Start / Now / Change).
  - Compact `FlatList` rows (virtualized, horizontal scroll or clean stacked metric grid per week so it works cleanly on narrow phones and `1.3x` font scale without clipping).
  - Ascending (`Week 1 → 52`) / Descending (`Latest first`) toggle via `SegmentedControl`.
- **Health Markers screen (`health-markers.tsx`):**
  - Grouped sections: **Blood markers** & **Cardiovascular**.
  - Calm inline disclaimer: *"For personal tracking only — not medical advice or diagnosis."*
  - Shows latest value, unit, date, delta from prior reading, and `LineChart` when `>= 2` readings exist.
- **`screenTestId`:** Add `screen-home-weekly-summary` and `screen-settings-health-markers`, register in `scripts/e2e/flowManifest.ts` and `.maestro/audit/`.
- **Accessibility:** Explicit `accessibilityLabel` on steppers, toggles, and summary cards reading units in full (e.g., `"7.5 hours"`, `"8,000 steps"`, `"Upper waist 33.5 inches"`). Support dark mode and safe-area insets.

---

## 8. Acceptance Criteria & Test Matrix

- [x] **AC-1 (FR-1):** Daily `stepsTarget` and `sleepTargetHours` persist in `profile.data` and reject out-of-range values → `shared/progress/dailyTargets.test.ts` + `app/app/(settings)/targets.tsx` (with `fitness_target_updated` event).
- [x] **AC-2 (FR-2, FR-9):** Daily `steps`, `sleepHours`, and optional `stress` save offline into `daily_inputs_YYYY-MM` and never coerce missing days to `0` → `lib/db/repositories/dailyInputsMerge.test.ts` + `components/progress/DailyInputsSheet.tsx`.
- [x] **AC-3 (FR-3):** Health Connect `sleep` toggle reads `SleepSession` (assigned to wake-up day) and respects `"manual"` precedence; `android.permission.health.READ_SLEEP` declared in `app.config.ts` (requires native rebuild + Play Console declaration).
- [x] **AC-4 (FR-4):** `TapeEntry` saves optional `upperWaist` & `lowerWaist`, computes Start/Now/Change in `cm` or `in`, and preserves legacy `waist` body-fat math → `lib/body/measurements.test.ts`.
- [x] **AC-5 (FR-5, FR-6):** Blood & cardio marker CRUD (incl. delete with undo) validates physiological bounds and handles `0`, `1`, and `>= 2` readings; `healthGoalFocus` and lifestyle conditions surface on Progress → `shared/progress/healthMarkers.test.ts`, `lib/db/repositories/healthMarkerOps.test.ts`.
- [x] **AC-6 (FR-7):** `buildWeeklySummary` computes exact top KPIs and up to 52 weekly rows in a single O(N) pass, honoring `weekStartsOn` and `dayRolloverMinutes`, with live `daily_inputs_*` reactivity → `shared/progress/weeklySummary.test.ts`, `lib/progress/useWeeklySummary.ts`.
- [x] **AC-7 (FR-8, Security):** `GET/PUT /v1/sync/state` persists `dailyInputs` and `healthMarkers` per user, rejects invalid/oversized payloads (`400`), isolates across users, and clears local keys on sign-out → `server/test/syncFitnessOs.test.ts`, `lib/sync/syncPayload.test.ts`.
- [ ] **AC-8 (UI):** All new/updated screens render cleanly in light & dark mode at default and `1.3x` font scale on a local Android emulator/device via ADB screenshots (+ pending Maestro flows in `scripts/e2e/selectFlows.test.ts`).
- [x] **Gate:** `npm run typecheck`, `npm run lint`, and `npm test` (plus `server/test/syncFitnessOs.test.ts`) pass with zero errors.

---

## 9. Human Review Sign-Off (Before Coding)

- **Reviewer:** User (chat approval) · **Date:** `2026-12-25` · **Decision:** `[x] Approved` · `[ ] Revise`

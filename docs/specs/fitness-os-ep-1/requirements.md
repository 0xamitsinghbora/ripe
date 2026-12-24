# Requirements Spec — Fitness OS Ep 1 Parity

> **Status:** `Approved`
> **Issue(s):** `TBD` (log in `docs/issues/TRACKER.md` before implementation)
> **Owner:** `TBD` · **Created:** `2026-12-25` · **Last Updated:** `2026-12-25`
> **Related Docs:** [HLD](./hld.md) · [LLD](./lld.md) · [Transcript](./fitness_is_hard_until_you_build_systems_like_this_full_transcript.md) · [Blank Progress Template CSV](./Copy%20of%20FitnessOS%20%E2%80%94%20Blank%20template%20-%20Progress.csv)

---

## 1. Problem & Goal

- **Problem statement:** Ripe already implements the core nutrition, strength training, bodyweight trend, and single-waist tracking loop, but it does not yet cover all layers of the Fitness OS Episode 1 framework ("The Fitness Pyramid" + 52-week Progress sheet). Users cannot set or log **daily step** and **sleep** targets/inputs, cannot track **upper vs. lower waist** separately, cannot record **health/blood/cardio output markers** or pick a **health-marker outcome**, and cannot inspect a **multi-week (up to 52-week) summary** combining all inputs and outputs in one place.
- **Target user / segment:** All Ripe users (free and Pro, Android and iOS) who want a single operating system covering nutrition, training, recovery, and measurable weekly progress. No AI quota required.
- **Proposed outcome:** Close every gap between Ripe and `fitness-os-ep-1` by adding optional step & sleep targets and daily history (manual + Android Health Connect), upper & lower waist tape measurements, a lightweight health/cardio marker log with an optional health-marker goal focus, and a multi-week (Weeks 1–52) Progress Summary view that unites weekly inputs and outputs — all local-first in MMKV and synced via `user_sync_state`.
- **Out of scope:**
  - iOS Apple Health / HealthKit integration (requires a separate native dependency approval & iOS spec).
  - Medical diagnosis, automated clinical recommendations, or PDF lab-report OCR parsing via Gemini (manual structured entry first; optional future AI spec).
  - Replacing existing physique twin onboarding or adaptive TDEE calibration logic.
  - Exporting directly to Google Sheets / Excel (may be added in a follow-up spec).
  - Stress/HRV wearable sync (manual 1–5 subjective stress check-in is included as `Should`; wearable HRV is out of scope).

---

## 2. Functional Requirements

| ID | Priority | Requirement | Affected Layer (`shared` / `server` / `lib` / `app`) |
| --- | --- | --- | --- |
| FR-1 | Must | **Auto-Set Step & Sleep Targets with Feedback:** Ripe automatically computes daily targets for **Steps** (`stepsTarget`, derived from goal, activity level, daily movement, and workouts) and **Sleep** (`sleepTargetHours`, derived from training load/goal, default `7.5–8.0 h`). Users do **not** have to set them manually — they only give lightweight feedback if a target isn't realistic (e.g., *"Too high / not possible"*, *"Feels easy"*) with an optional fine-adjust stepper. | `shared`, `lib`, `app` |
| FR-2 | Must | **Auto-Synced Steps & Sleep (Wearable / Phone via Health Connect):** Users do **not** manually log daily steps or sleep. Either a wearable or the phone feeds `steps` and `sleepHours` automatically via Android Health Connect into persistent monthly MMKV history (`daily_inputs_YYYY-MM`). Optional per-day correction is supported only as a quiet fallback (`source: "manual"`), never as the primary workflow. Missing days remain unset (never coerced to `0`). | `shared`, `lib`, `app` |
| FR-3 | Must | **Persistent Health Connect History (Android):** Extend `lib/health/healthConnect.ts` to read `SleepSession` (opt-in toggle on Health screen) and persist historical daily `steps` and `sleepHours` into the monthly daily-inputs store on sync (backfill up to 30 days on connect). Manual edits for a day take precedence or clearly mark source (`"manual" \| "health_connect"`). | `lib`, `app` |
| FR-4 | Must | **Upper & Lower Waist Measurements:** Extend tape measurements (`TapeEntry`) to support optional `upperWaist` and `lowerWaist` (stored in cm, displayed in user's `measurementSystem` — `in` or `cm`) alongside existing `waist`, `neck`, and `hip`. Show **Start**, **Now**, and **Change** for both upper and lower waist on the Measurements screen. Existing single-waist entries continue working without breakage. | `shared`, `lib`, `app` |
| FR-5 | Must | **Health & Cardio Output Markers Log:** Users can manually record dated output readings across two groups: (a) **Blood markers** — fasting glucose, HbA1c, total cholesterol, LDL, HDL, triglycerides, vitamin D, vitamin B12, iron/ferritin; (b) **Cardiovascular markers** — systolic/diastolic blood pressure (mmHg), resting heart rate (bpm). Each reading stores date, metric key, numeric value, canonical unit, and optional note. Users can view latest value, delta vs. previous, and simple trend over time. | `shared`, `lib`, `app` |
| FR-6 | Must | **Outcome Layer · Health-Marker Focus:** Allow users to optionally select a primary/secondary health-marker outcome (e.g., blood sugar, cholesterol/lipids, vitamins, fatty liver/PCOS/BP) in Profile / Goal settings without overriding the calorie/macro physique goal calculator. Display it on the Progress overview alongside the physique goal and lifestyle conditions (`pcos`, `hypothyroidism`, `prediabetes`). | `shared`, `lib`, `app` |
| FR-7 | Must | **Multi-Week Progress Summary (Weeks 1–52):** Provide a multi-week summary view (accessible from Progress and Weekly Report) showing weekly rows from Week 1 up to 52 weeks (descending newest-first or ascending template toggle): **Week # & Date Range**, **Avg Weight** (weekly mean, kg/lbs), **Avg Calories**, **Avg Protein (g)**, **Avg Steps**, **Avg Sleep (h)**, **Workouts**, **Upper Waist**, and **Lower Waist**. Top summary card shows **Starting Weight**, **Now · Weekly Avg**, **Lost/Gained So Far**, and **Upper / Lower Waist (Start, Now, Change)** matching the Fitness OS Progress CSV template. | `shared`, `lib`, `app` |
| FR-8 | Must | **Cloud Sync & Account Isolation:** Sync daily inputs (`steps`, `sleepHours`, optional `stress`), upper/lower waist entries (already inside `profile.measurements`), `stepsTarget`/`sleepTargetHours`/`healthGoalFocus` (inside `profile.data`), and `healthMarkers` via `GET/PUT /v1/sync/state`, clearing them on sign-out / account switch. | `shared`, `server`, `lib` |
| FR-9 | Must | **Offline-First & Degraded Behavior:** All target edits, daily step/sleep logs, waist tape entries, health markers, and the 52-week summary must compute and persist 100% locally in MMKV with zero network dependency. | `lib`, `app` |
| FR-10 | Should | **Optional Daily Stress Rating:** Allow users to log an optional subjective daily stress score (`1–5`, low to high) inside the daily recovery input sheet, displayed in weekly averages. | `shared`, `lib`, `app` |
| FR-11 | Should | **Cardio Fitness Output Marker:** Allow optional logging of a simple cardio fitness reading (e.g., estimated VO₂ max or 5 km time / resting HR trend) under Performance/Health outputs. | `shared`, `lib`, `app` |
| FR-12 | Should | **Setup Continuity (Onboarding/Targets Hint):** Surface optional Steps and Sleep target cards in the post-onboarding targets flow (without forcing extra friction on existing onboarding steps). | `app`, `lib` |
| FR-13 | Could | **CSV Export of 52-Week Summary:** Export the user's computed weekly summary table as a CSV matching the column layout of `Copy of FitnessOS — Blank template - Progress.csv`. | `lib`, `app` |

### User Flows & Edge Cases
- **Happy path (daily operator loop):** User opens Home or Progress → sees today's quick input summary (Calories, Protein, Workout, Steps, Sleep) → logs/syncs steps & sleep in 2 taps → logs biweekly upper/lower waist and periodic blood/BP readings → checks **Weekly Summary (1–52 weeks)** to see inputs driving output trends.
- **Offline / poor network:** Every read and write hits local MMKV repositories immediately. Sync queues via existing `autoSyncController` when online.
- **Empty / zero / boundary states:**
  - Unlogged days are omitted from weekly averages (`avgSteps`, `avgSleepHours`, `avgWeight`) so missing logs never pull averages toward `0`.
  - Waist readings entered before upper/lower existed remain valid; UI shows `—` for unset upper/lower sites instead of guessing.
  - Blood/cardio markers with 1 reading show the value without a delta pill; trend line appears at `>= 2` readings.
  - Respect `measurementSystem` (`kg`/`lbs`, `cm`/`in`), `firstDayOfWeek` (`auto`/`monday`/`sunday`/`saturday`), and waking-day `dayRolloverMinutes` (night-shift users).
  - Clamp invalid inputs: `steps` (`0..150_000`), `sleepHours` (`0..24`), `waist` (`30..250 cm`), blood/cardio marker physiological bounds (e.g., systolic `60..260`, diastolic `30..160`, RHR `30..220`, HbA1c `3..20%`).
  - Double-tap protection on save buttons and idempotent Health Connect backfill keyed by local day `YYYY-MM-DD`.
- **Entitlement & quota behavior:** Core Fitness OS tracking (targets, daily steps/sleep, upper/lower waist, health markers, 52-week summary) is **free for all tiers** and consumes **0 AI quota**.

---

## 3. Non-Functional Requirements (NFRs)

Reference baseline targets in [`docs/architecture/HLD.md`](../../architecture/HLD.md) (100k MAU target architecture).

| Category | Target / Constraint | Notes |
| --- | --- | --- |
| **Scale** | Up to 100k MAU | No new server endpoints required; piggybacks on existing `GET/PUT /v1/sync/state`. |
| **Latency** | Local computation `< 16 ms` for 52-week rollup; Sync PUT/GET p95 `< 150 ms` | Pure in-memory aggregation from indexed monthly MMKV buckets. |
| **Availability** | 100% local functionality offline | Server/Valkey downtime only defers cross-device sync. |
| **AI Cost Budget** | `$0` / `0 tokens` | Fully deterministic; no Gemini calls anywhere in this spec. |
| **Performance (Mobile)** | Smooth 60 fps scroll on 52-row weekly summary on mid-range Android | Use virtualized `FlatList` / `SectionList` and `useMemo` per window; memoized row components. |
| **Storage Bounds** | `< 20 KB/year` per user for `daily_inputs_YYYY-MM` + `< 10 KB` typical for `health_markers` | Monthly bucket split prevents unbounded single-key MMKV JSON re-serialization. |
| **Observability** | Consent-gated PostHog events: `daily_input_logged`, `health_marker_logged`, `weekly_summary_viewed`, `fitness_target_updated` | Zero raw medical values or biomarker numbers sent to PostHog (send metric key + source only). |

---

## 4. Business Constraints

- **Monetization / tier gating:** All Fitness OS Ep 1 tracking features are free (core retention loop, zero AI cost). Does not alter `shared/pricing/catalog.ts`.
- **Regional / cultural rules:**
  - Support both `cm` and `in` (template CSV uses inches for waist and kg for weight — display respects user's `measurementSystem` and `weightUnit`).
  - Support India-common units for blood markers (mg/dL default for glucose/lipids, `%` for HbA1c, ng/mL for vitamin D, pg/mL for B12) with clear unit labels.
  - Non-judgmental, calm copy matching Ripe's tone; no clinical diagnosis language.
- **Platform parity:** Android Health Connect (`Steps`, `SleepSession`) supported in this spec; iOS shows manual entry cleanly with the existing `"Apple Health isn't supported yet"` notice on the Health screen. Local-only Android verification via ADB screenshot check.
- **Dev vs. Prod separation:** Identical behavior under `EVERYONE_PRO=true` and `EVERYONE_PRO=false`.
- **Dependencies:** **Zero new npm dependencies.** Reuses existing `react-native-health-connect`, `lucide-react-native`, `components/ui/`, MMKV, Zod, and Drizzle.

---

## 5. Security & Safety Requirements

- [x] **Authentication & authorization:** Sync reads/writes strictly scoped by authenticated `userId` in existing `GET/PUT /v1/sync/state`; cross-user isolation enforced by existing session middleware.
- [x] **No sensitive health data in analytics/logs:** PostHog events and error logs must **never** include exact blood glucose, HbA1c, cholesterol, BP, weight, waist, or free-text marker notes.
- [x] **Input validation & size bounds:** Strict Zod validation on server sync payloads (`dailyInputs` bucket count/date-key/numeric bounds; `healthMarkers` array cap e.g. `max 1000`, note `max 240 chars`) and client repo guards.
- [x] **No AI / prompt-injection surface:** Zero LLM calls in this spec.
- [x] **Secrets handling:** No new secrets or env vars required.
- [x] **App permissions & store policies:** Adding `read:SleepSession` on Android Health Connect requires updating the Health Connect permission declaration/rationale (Play Console Data Safety / Health Connect declaration). User toggles sleep sync opt-in via the existing Health screen switch.
- [x] **Medical disclaimer:** Health markers screen clearly states readings are for personal tracking only and not medical advice or diagnosis.

---

## 6. Measurable Success Criteria

| Metric | Baseline | Target | Measurement Source |
| --- | --- | --- | --- |
| Users logging steps or sleep `>= 3 days/week` | `0%` (not available) | `>= 25%` of active weekly users | PostHog (`daily_input_logged`, metric key only) |
| Users opening 52-week Progress Summary | `0%` (not available) | `>= 20%` of users visiting Progress | PostHog (`weekly_summary_viewed`) |
| Users recording upper & lower waist on tape save | `0%` (single waist only) | `>= 40%` of tape entries | PostHog (`tape_saved`, boolean flags only) |
| Sync error rate for extended `user_sync_state` | Current baseline | `< 0.5%` | Sentry / server logs |
| Crash/ANR regression on Progress / Summary screens | `0` | `0` | Sentry / local ADB smoke |

---

## 7. Open Questions

- **Open questions resolved (2026-12-25):**
  1. Manual override permanently wins over Health Connect sync per field/day (`source: "manual"`).
  2. Users do **not** log steps/sleep manually — wearable or phone inputs them automatically via Health Connect; surface synced activity & easy Health Connect connection wherever helpful (Home, Progress, Health settings).
  3. Steps & Sleep targets are auto-calculated; users only give feedback if a target is not realistic/possible.
  4. Standard units used everywhere (`mg/dL`, `%`, `ng/mL`, `pg/mL`, `mmHg`, `bpm`, `mL/kg/min`).
  5. Play Console Health Connect `SleepSession` declaration approved.

---

## 8. Human Validation (Mandatory Before HLD / Implementation)

> **Hard gate:** Do **not** begin HLD/LLD implementation or write application code until a human signs off below.

- **Reviewer:** User (chat approval)
- **Decision:** `[x] Approved` · `[ ] Approved with changes` · `[ ] Needs revision`
- **Date:** `2026-12-25`
- **Notes / Constraints Confirmed:** Auto-synced steps & sleep via Health Connect (phone/wearable), manual wins on override, auto-calculated step/sleep targets with user feasibility feedback, standard biomarker units everywhere.

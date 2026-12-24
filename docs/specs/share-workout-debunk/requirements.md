# Requirements Spec — Share Workout to Ripe (Save & Debunk / Safety Check)

> **Status:** `Draft`
> **Issue(s):** `TBD` (log in `docs/issues/TRACKER.md` on approval)
> **Owner:** `TBD` · **Created:** `2026-12-24` · **Last Updated:** `2026-12-24`
> **Related Docs:** [HLD](./hld.md) · [LLD](./lld.md) · [Recipe Spec](../share-recipe-suggest/requirements.md) · [Future Idea: Video Debunk Plugin](../future-ideas/video-debunk-plugin.md)

---

## 1. Problem & Goal

- **Problem statement:** Social media (YouTube Shorts, Instagram Reels, TikTok) is full of viral workout routines that often contain junk volume, dangerous or poor-ROI exercises, spot-reduction promises ("lose belly fat in 7 days"), missing warm-ups, mismatched equipment, or movements that aggravate a user's existing injuries. Today Ripe lets users build routines manually (`CreateRoutineModal`), generate deterministic plans (`POST /v1/plans/workout`), or voice-log past sessions — there is **no way** to share a workout from social media to save it as a routine or check whether it is actually safe and effective for the user.
- **Target user / segment:** Android & iOS Ripe users across beginner, intermediate, and advanced levels who save gym/home workouts from YouTube Shorts, Instagram Reels, TikTok, or websites.
- **Proposed outcome:** From any app's Share button, the user selects **Ripe → Check & save workout**. Ripe extracts the structured exercises/sets/reps (reusing the shared intake ladder from [share-recipe-suggest](../share-recipe-suggest/requirements.md)), runs a **deterministic-first debunk & personal fit audit** against the user's goal, experience level, equipment, injury list, recent pain alerts (`getRecentWorkoutPainAlerts`), and weekly volume balance (`VOLUME_TARGETS`), plus optional AI explanation of viral claims. Ripe shows a clear verdict (`good_fit`, `modify`, `skip_or_caution`), flags harmful/mythical claims with safer canonical swaps, and lets the user save either the **improved safe version** or the **original** as a reusable `WorkoutRoutine`.
- **Out of scope:**
  - Medical diagnosis, physical therapy prescriptions, or clearance for acute injuries.
  - Scraping private/logged-in feeds or bypassing CAPTCHAs / anti-bot gates.
  - Downloading/storing third-party videos or performing computer-vision form tracking from video frames.
  - General non-workout video fact-checking — moved out of the mobile app to a future Gemini/ChatGPT/web plugin ([video-debunk-plugin.md](../future-ideas/video-debunk-plugin.md)).

---

## 2. Functional Requirements

| ID | Priority | Requirement | Affected Layer (`shared` / `server` / `lib` / `app`) |
| --- | --- | --- | --- |
| FR-1 | Must | Reuse `lib/share/` + `app/app/(share)/intake.tsx` so sharing from YouTube Shorts, Instagram Reels, TikTok, or web URLs offers **Check & save workout** and opens `app/app/(workout)/import.tsx`. | `app`, `lib` |
| FR-2 | Must | Use the compliant 3-tier intake ladder (safe public metadata/HTML via `publicFetch.ts` → OS share caption/text → instant caption paste or screenshot picker) and explicitly disclose `sourceBasis` (never claim to have watched an unseen video). | `shared`, `server`, `lib`, `app` |
| FR-3 | Must | Extract structured workout items (`exerciseName`, mapped canonical `exerciseId` from `shared/planning/exerciseLibrary.ts` when matched, `sets`, `reps`, `restSeconds`, `equipment`, `notes`) and any **claims made** (e.g., "burns lower belly fat", "200 reps daily for abs"). | `shared`, `server`, `lib` |
| FR-4 | Must | Run a **deterministic personal fit & debunk audit** on the extracted workout checking: (1) injury/joint safety via `isExerciseSafeForInjuries` + user's `getRecentWorkoutPainAlerts`, (2) equipment availability against profile equipment, (3) beginner junk-volume / excessive sets per session vs. `VOLUME_TARGETS`, (4) push/pull or muscle imbalance flags (`workoutEngineBalance.ts`), (5) missing rest/warm-up or daily-failure red flags, and (6) known workout-myth claim patterns (spot reduction, sweating = fat loss, toning-only high reps, "no carbs after workout"). | `shared`, `server`, `lib` |
| FR-5 | Must | Output a calm, plain-English verdict: `good_fit` ("Solid for you"), `modify` ("Good base — fix a couple things"), or `skip_or_caution` ("Not a great fit for you"), each flag stating *what*, *why*, and a **one-tap safer swap** from `shared/planning/exerciseLibrary.ts`. | `shared`, `server`, `app` |
| FR-6 | Must | Optional AI nuance pass (when Gemini is allowed and deterministic rules alone miss context/claims) explains *why* a viral claim is misleading or nuanced, strictly grounded in exercise science and never fabricating citations. | `server` |
| FR-7 | Must | Allow the user to review/edit sets, reps, rest, and apply suggested swaps inline, then tap **Save routine** to persist directly into `WorkoutSessionContext.saveRoutine` (with optional `sourceUrl` & `auditSummary` metadata). | `lib`, `app` |
| FR-8 | Must | Offer **Start now** immediately after saving, and keep a subtle caution note if the user explicitly saves a routine flagged `skip_or_caution`. | `app`, `lib` |
| FR-9 | Must | Offer one-tap handoff to [share-recipe-suggest](../share-recipe-suggest/requirements.md) if the link isn't a workout routine. | `app`, `lib` |
| FR-10 | Must | Offline / degraded behavior: Queue shared URL/caption locally in `shared_inbox_queue` when offline; if Gemini is unavailable, still run deterministic `voiceWorkoutParser` + injury/volume audit on pasted exercise lists. | `lib`, `app` |

### User Flows & Edge Cases
- **Happy path (Reels PPL / Glute / Ab workout):** User shares a Reel → Ripe → "Check & save workout" → pastes caption (or picks screenshot if IG blocks fetch) → Ripe extracts 6 exercises + claim "Melts lower belly fat in 14 days" → Audit shows verdict **Modify** ("Spot reduction doesn't work — core moves strengthen abs, overall fat loss comes from a calorie deficit", "Barbell Back Squat flagged for your knee injury → swap for Goblet Squat or Leg Press", "18 total chest sets in one day is junk volume for a beginner → trim to 3 sets per move"). User taps **Apply suggested fixes** → **Save routine** → appears on Train tab under Routines.
- **No injury / solid workout:** Verdict **Good fit** ("Matches your dumbbells and intermediate goal. Balanced push/pull. Ready to save.")
- **Unreadable video:** Returns HTTP `200` `status: "needs_input"` with caption + screenshot picker. Never invents exercises.
- **Pain alert match:** If user logged shoulder pain on Overhead Press recently (`getRecentWorkoutPainAlerts`), flag it even if profile `injuries` is empty.
- **Entitlement & quota behavior:**
  - Deterministic parsing (structured exercise lists) + deterministic injury/volume/myth audit: **free for everyone, zero Gemini cost**.
  - AI extraction from messy captions/screenshots or AI claim explanation: gated by `beforeAiCall` (Pro when `EVERYONE_PRO=false` in prod; dev uses `EVERYONE_PRO=true`).

---

## 3. Non-Functional Requirements (NFRs)

Reference baseline targets in [`docs/architecture/HLD.md`](../../architecture/HLD.md) (100k MAU).

| Category | Target / Constraint | Notes |
| --- | --- | --- |
| **Scale** | Up to 100k MAU; morning & post-work gym bursts (06:00–09:00, 17:00–21:00 IST) | Shared cache keyed by canonical URL/video ID (profile-independent extraction!) |
| **Latency** | Deterministic audit p95 `< 100 ms` · Cache hit p95 `< 250 ms` · AI extraction + debunk p95 `< 4.5 s` | Personalization runs **after** cached extraction so cache hit rate stays high |
| **Availability** | Graceful degradation to deterministic line parser + injury/volume audit when Gemini is down | |
| **AI Cost Budget** | `0` tokens on cache hits and structured workout lists; `<= 1,800` input / `<= 1,000` output tokens (`DEFAULT_MODEL`, `thinking: "minimal"`) on cache miss; screenshot `mediaResolution: "medium"` | Separate extraction (cacheable globally) from user-specific audit (deterministic, local/server free!) |
| **Performance (Mobile)** | Zero lag on Train tab; saved routines follow existing `WorkoutRoutine` shape | |
| **Observability** | Consent-gated PostHog: `workout_import_started`, `workout_import_completed` (`source_platform`, `verdict`, `flag_count`, `cache_hit`), `workout_fixes_applied`, `workout_routine_saved` | Never log private injury details verbatim to Sentry/analytics |

---

## 4. Business Constraints

- **Monetization / tier gating:** Deterministic safety/injury audit is **free** (trust & safety feature). AI extraction of unstructured captions/screenshots uses existing `beforeAiCall` quota/Pro policy.
- **Safety / liability:** Clear non-medical disclaimer on `skip_or_caution` injury flags ("Not medical advice — stop if something hurts and check with a physio/doctor").
- **Platform parity:** Android & iOS via shared `lib/share/`. Local-only Android verification over ADB.
- **Dependencies:** Reuses the single share-sheet decision from [share-recipe-suggest](../share-recipe-suggest/requirements.md); no additional npm dependencies needed beyond that.

---

## 5. Security & Safety Requirements

- [ ] **Auth & authorization:** `POST /v1/workouts/import-debunk` requires auth when `AUTH_REQUIRED=true`. No cross-user leakage of injuries/pain notes (personal context is never stored in shared cache).
- [ ] **Rate limiting & AI quota:** `beforeAiCall` on AI extraction/explanation only; deterministic audit runs under `planLimit`.
- [ ] **SSRF & input bounds:** All outbound fetches via `server/src/net/publicFetch.ts`. Zod bounds: URL `<= 2048` chars, `rawText <= 6000` chars, `imageBase64 <= 4 MB` decoded, extracted exercises `<= 20`.
- [ ] **Prompt-injection defenses:** Untrusted workout captions/transcripts/screenshots wrapped in delimiters inside user message only; Gemini outputs validated with JSON schema & mapped against canonical `EXERCISE_LIBRARY` IDs.
- [ ] **Privacy:** Profile injuries and recent pain notes are evaluated deterministically and never cached globally or sent to PostHog/Sentry.
- [ ] **UI compliance:** Plus Jakarta Sans, `train` semantic family via `useColorFamily` (`warning` / `success` / `error` tokens for flags), one ink `accent` CTA per screen, no hex literals, no gradients, no `✦`.

---

## 6. Measurable Success Criteria

| Metric | Baseline | Target | Measurement Source |
| --- | --- | --- | --- |
| Workout share → saved routine rate | N/A | `>= 45%` | PostHog |
| % of users accepting ≥1 suggested safety/volume fix | N/A | `>= 35%` on `modify` / `skip_or_caution` verdicts | PostHog |
| Cache hit rate on viral workout URLs | `0%` | `>= 50%` | Server logs |
| False-negative rate on known injury/myth eval cases | N/A | `0%` on curated deterministic test suite + `>= 90%` live Gemini rubric | Unit tests + `npm run eval:llm` |

---

## 7. Open Questions

- [ ] **Community/trainer trust score:** Should v1 stay purely rule- and evidence-based (no creator rating/shaming)? *(Recommended: yes — critique the routine and claim, not the creator's personality.)*
- [ ] **Workout plan replacement:** In v1, imported workouts save as standalone **Routines** (leaving the generated weekly plan untouched). Should v1.1 allow swapping an imported routine into a specific plan day?
- [ ] **Daily-challenge workouts:** How should "30-day 100 pushup challenge" style single-exercise challenges be flagged (`modify` with recovery advice vs. saveable timer routine)?

---

## 8. Human Validation (Mandatory Before HLD / Implementation)

> **Hard gate:** Do **not** begin implementation or write application code until a human signs off below.

- **Reviewer:** `<name>`
- **Decision:** `[ ] Approved` · `[ ] Approved with changes` · `[ ] Needs revision`
- **Date:** `YYYY-MM-DD`
- **Notes / Constraints Confirmed:** `<comments>`

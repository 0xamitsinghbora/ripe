# High-Level Design (HLD) — Share Workout to Ripe (Save & Debunk / Safety Check)

> **Status:** `Draft`
> **Requirements Spec:** [requirements.md](./requirements.md)
> **Issue(s):** `TBD`
> **Owner:** `TBD` · **Created:** `2026-12-24` · **Last Updated:** `2026-12-24`

---

## 1. Context & Scope

- **Summary:** Adds a workout import & debunk pipeline that reuses `shared/share/` and `lib/share/` from the recipe spec, separates **cacheable public workout extraction** (URL/caption/screenshot → canonical exercises + extracted claims) from **private deterministic personalization & debunking** (`shared/planning/workoutAudit.ts` using `exerciseLibrary.ts`, `workoutEngineBalance.ts`, injuries, recent pain alerts, equipment, and myth patterns), and saves approved routines directly via `WorkoutSessionContext.saveRoutine`. Covers FR-1 through FR-10.
- **Non-goals:** Video downloading/pose estimation, medical clearance, overwriting the user's generated weekly plan automatically, or creator-shaming ratings.

---

## 2. System Architecture & Component Boundaries

```mermaid
flowchart LR
    OS["OS Share Sheet\n(YT Shorts / IG Reels / TikTok / Web)"] --> Intake["Shared Intake\n(lib/share/ + app/app/(share)/)"]
    Intake -->|"Workout intent"| Screen["Workout Import & Audit\n(app/app/(workout)/import.tsx)"]
    Screen --> API["POST /v1/workouts/import-debunk"]
    API --> Net["publicFetch.ts (SSRF-safe)\n+ Canonicalizer"]
    API --> Svc["services/workoutImport.ts"]
    Svc --> Cache[("Valkey / lookup_cache\n(public extracted routine ONLY)")]
    Svc -.->|"Cache & deterministic parse miss"| AI["Gemini API\n(DEFAULT_MODEL)"]
    Svc --> Audit["shared/planning/workoutAudit.ts\n(deterministic safety + myth check)"]
    Screen --> LocalAudit["Client applies personal pain alerts\n& WorkoutSessionContext.saveRoutine"]
```

| Component / Folder | Responsibility | Allowed Dependencies | Forbidden Dependencies |
| --- | --- | --- | --- |
| `shared/planning/workoutAudit.ts` | Deterministic debunk/safety rules: injury checks (`isExerciseSafeForInjuries`), `VOLUME_TARGETS` junk-volume check, push/pull ratio, rest/frequency flags, curated workout-myth regex/claim matcher, safer exercise swap picker | Pure TS (`shared/planning/exerciseLibrary.ts`, `shared/domain.ts`) | React, RN, Node built-ins |
| `shared/api.ts` | `WorkoutImportRequest`, `WorkoutImportResponse`, `ExtractedWorkout`, `WorkoutAuditReport`, `WorkoutAuditFlag` | Pure TS | Framework/Node |
| `server/src/services/workoutImport.ts` | 3-tier fetch ladder, deterministic line parser (`parseVoiceWorkoutTranscript` reuse), optional Gemini extraction + claim debunk explanation, public cache | `shared/`, `server/src/net/`, `server/src/ai/` | `lib/`, `app/`, `components/` |
| `lib/workout/useWorkoutImport.ts` | Calls API, merges local `getRecentWorkoutPainAlerts` (never leaves device unless user explicitly includes), applies suggested fixes, saves via `saveRoutine` | `shared/`, `lib/api/client.ts`, `lib/workout/` | JSX, `server/`, raw `fetch` |
| `app/app/(workout)/import.tsx` & `components/workout/import/` | Thin review UI: `sourceBasis` note, verdict card, expandable flags with "Apply swap" buttons, editable routine rows, sticky "Save routine" CTA | `components/ui/`, `lib/` | Business logic, direct MMKV |

---

## 3. Data Flow

### Online Flow
1. User shares a YouTube Short / Instagram Reel / TikTok / blog workout link (or text/screenshot) to Ripe.
2. `lib/share/` hands off `{ url, rawText, localImageUri? }` to `app/app/(workout)/import.tsx`.
3. Client calls `POST /v1/workouts/import-debunk` with `{ url?, rawText?, imageBase64?, profileContext? }` (note: `profileContext` contains only coarse non-PII training parameters: `level`, `goal`, `equipment`, `injuries`, `daysPerWeek` — never name/email/weight).
4. **Public Extraction (cacheable by canonical URL/video ID):**
   - Check Valkey / `lookup_cache` (`workout-import:v1:<platform>:<canonicalId>`).
   - On miss: safe public fetch via `publicFetch.ts` → combine with `rawText` → if insufficient text & no image, return HTTP `200` `status: "needs_input"`.
   - Try deterministic exercise-list parser (reusing `shared/planning/voiceWorkoutParser.ts` helpers) before calling Gemini.
   - On AI path: Gemini (`DEFAULT_MODEL`, `thinking: "minimal"`, JSON schema) extracts `{ title, exercises[], rawClaims[], claimExplanations? }`. Maps every exercise name to canonical `EXERCISE_LIBRARY` IDs where confidence is high.
   - Store **only** the public extracted routine + raw claims in cache (never user injuries or personalized verdict).
5. **Personal Audit (always fresh, 100% deterministic, zero AI cost):**
   - Run `auditWorkout(extractedWorkout, profileContext)` from `shared/planning/workoutAudit.ts`.
   - On the client, merge local `getRecentWorkoutPainAlerts(workoutHistory, 2)` into the audit flags so recent gym pain notes never need to leave the device!
6. User sees verdict (`good_fit` / `modify` / `skip_or_caution`), taps **Apply suggested fixes** (or toggles individual swaps/set trims), edits if desired, and taps **Save routine** → persists via `WorkoutSessionContext.saveRoutine`.

### Offline / Degraded Flow
- Offline shares wait in `shared_inbox_queue` (same queue as Recipe spec, tagged `intent: "workout"`).
- If Gemini is unavailable, user can paste exercises line-by-line (e.g., `Bench press 3x10`, `Squat 4x8`) → client runs `parseVoiceWorkoutTranscript` + `auditWorkout` **100% locally offline**!

---

## 4. Scalability & Bottlenecks (Target: 100k MAU)

- **Key optimization — split extraction from personalization:** A viral Instagram workout shared by 5,000 users with different injuries/equipment triggers **1** cached extraction + 5,000 sub-millisecond deterministic audits.
- **Database load:** Zero new Postgres tables in v1 (uses existing Valkey + `lookup_cache` + `ai_usage_ledger`).
- **AI cost & latency:** Cache hits `< 200 ms`, `0` tokens. Misses `<= 1,800` input / `<= 1,000` output tokens.
- **Failure modes:**
  - *IG/TikTok blocks fetch* → HTTP `200` `needs_input` + caption/screenshot picker.
  - *Unrecognized exercise name* → Keep user-facing raw name, flag "Not in Ripe's exercise library — double-check form", still saveable.
  - *AI returns absurd set counts (e.g., 500 sets)* → Parser clamps `sets` to `[1, 20]` and triggers high-volume warning flag.

---

## 5. Dev vs. Prod Pipeline & Rollout Plan

- **Dev:** Local Docker + `EVERYONE_PRO=true` + scripted AI server (`npm run e2e:server`) for Maestro; live Gemini evals via `npm run eval:llm`.
- **Prod:** Coolify + Hetzner VPS + `AUTH_REQUIRED=true` + `EVERYONE_PRO=false` + `VALKEY_URL` + `AI_DAILY_GLOBAL_LIMIT`.
- **Rollout:** Ships alongside or right after the shared `lib/share/` native binary update (see [share-recipe-suggest HLD](../share-recipe-suggest/hld.md)). Server endpoint is purely additive (zero impact on existing mobile versions).
- **Rollback:** Disable server AI extraction flag (`WORKOUT_IMPORT_AI_ENABLED=false`) while keeping deterministic parser + audit active.

---

## 6. Trade-Offs Considered

| Option | Pros | Cons | Decision |
| --- | --- | --- | --- |
| Cache full personalized verdict per user | Simpler server flow | Terrible cache hit rate, risks leaking injuries across users | **Rejected** |
| Cache public extracted workout + run deterministic personal audit | High cache hit rate, zero injury leakage, instant swaps | Small client merge step for pain alerts | **Chosen** |
| Let Gemini directly judge safety & injuries | Flexible prose | Hallucination risk on contraindications, higher cost, slower | **Rejected** (deterministic rules are source of truth; AI only explains claims) |
| Save as standalone `WorkoutRoutine` | Matches existing `WorkoutSessionContext`, non-destructive | Doesn't auto-edit weekly plan | **Chosen for v1** |

---

## 7. Architecture Decision Records (ADRs)

### ADR-001: Deterministic Safety Audit Is Authoritative
- **Context:** Giving bad injury/exercise advice hurts user safety and trust.
- **Decision:** All injury contraindications (`isExerciseSafeForInjuries`), volume limits (`VOLUME_TARGETS`), push/pull imbalances, and core workout myths are evaluated deterministically in `shared/planning/workoutAudit.ts`. Gemini may extract text and explain nuances, never override a safety flag.
- **Consequences:** Auditable, testable, zero-cost safety checks that work even offline.

---

## 8. Security & Verification Strategy

- **Threat model:** SSRF (via `publicFetch.ts`), prompt injection in viral captions attempting to hide dangerous advice or bypass safety flags (prevented by ADR-001 + delimited prompts + JSON schema), privacy leakage of injuries/pain notes (never cached globally, never sent to Sentry/PostHog).
- **Verification:** Extensive unit tests for `workoutAudit.ts` (every injury tag, spot-reduction myth, junk volume, push/pull imbalance, safer swaps); server tests for cache isolation & SSRF; live Gemini evals (`evals/`) including misleading workout claims and prompt injection; Maestro E2E + local ADB screenshot check.

---

## 9. Human Review Sign-Off

- **Reviewer:** `<name>` · **Date:** `YYYY-MM-DD` · **Decision:** `[ ] Approved` · `[ ] Revise`

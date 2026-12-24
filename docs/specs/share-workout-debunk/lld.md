# Low-Level Design (LLD) — Share Workout to Ripe (Save & Debunk / Safety Check)

> **Status:** `Draft`
> **Requirements:** [requirements.md](./requirements.md) · **HLD:** [hld.md](./hld.md)
> **Issue(s):** `TBD`
> **Implementation Order:** `shared/` → `server/` → `lib/` → `components/` & `app/`

---

## 1. Exact File Plan

| Layer | Path | Action (`NEW` / `UPDATE`) | Purpose |
| --- | --- | --- | --- |
| `shared/` | `shared/planning/workoutAudit.ts` | `NEW` | Deterministic workout safety, volume, balance, equipment, and myth auditor + safer swap resolver |
| `shared/` | `shared/planning/workoutAudit.test.ts` | `NEW` | Unit tests covering injury flags, pain notes, spot reduction, junk volume, push/pull, clamps |
| `shared/` | `shared/api.ts` | `UPDATE` | Add `WorkoutImportRequest`, `WorkoutImportResponse`, `ExtractedWorkout`, `WorkoutAuditFlag`, `WorkoutAuditReport` |
| `server/` | `server/src/routes/requestSchemas.ts` | `UPDATE` | Add `WorkoutImportSchema` with strict Zod bounds |
| `server/` | `server/src/ai/schemas.ts` | `UPDATE` | Add `WORKOUT_IMPORT_SCHEMA` JSON schema |
| `server/` | `server/src/ai/prompts.ts` | `UPDATE` | Add `workoutImportSystemPrompt` (prefix-cached canonical names) + `workoutImportUserPrompt` (untrusted delimiters) |
| `server/` | `server/src/services/workoutImport.ts` | `NEW` | 3-tier fetch ladder, deterministic parser fallback, cached extraction, optional claim explanation |
| `server/` | `server/src/routes/coachingRoutes.ts` | `UPDATE` | Register `POST /v1/workouts/import-debunk` |
| `server/` | `server/test/workoutImport.test.ts` | `NEW` | Integration tests: cache separation from injuries, `needs_input`, SSRF block, deterministic path, bounds |
| `lib/` | `lib/api/client.ts` | `UPDATE` | Add `importWorkoutDebunk(request)` method |
| `lib/` | `lib/share/shareIntake.ts` | `UPDATE` | Wire `"workout"` destination route → `/app/(workout)/import` |
| `lib/` | `lib/workout/useWorkoutImport.ts` | `NEW` | Orchestrates API call, local pain-alert audit merge, apply-fix toggles, `saveRoutine` |
| `lib/` | `lib/workout/useWorkoutImport.test.ts` | `NEW` | Unit tests for swap application & local pain-alert merge |
| `lib/` | `lib/workout/sessionTypes.ts` | `UPDATE` | Add optional `sourceUrl?: string`, `sourcePlatform?: SharePlatform`, `auditVerdict?: WorkoutAuditVerdict` on `WorkoutRoutine` |
| `ui/` | `app/app/(workout)/import.tsx` | `NEW` | Thin screen: intake fallback (caption/screenshot), verdict summary, flags, editable exercises, sticky Save routine |
| `ui/` | `components/workout/import/WorkoutVerdictCard.tsx` | `NEW` | Calm verdict card (`good_fit` / `modify` / `skip_or_caution`) + myth debunk summary |
| `ui/` | `components/workout/import/WorkoutFlagList.tsx` | `NEW` | Flag rows with reason + one-tap "Use safer swap" / "Trim sets" action |
| `ui/` | `components/workout/import/ImportedExerciseRow.tsx` | `NEW` | Editable exercise row (sets, reps, rest, swap badge, remove) |
| `tests/` | `evals/datasets/cases.json` | `UPDATE` | Add viral workout debunk + prompt-injection cases (live Gemini) |

---

## 2. Shared Types & API Contracts (`shared/api.ts`)

### Endpoint: `POST /v1/workouts/import-debunk`
- **Auth:** `requireAuth` (optional when `AUTH_REQUIRED=false`; enforced in prod). AI extraction/explanation gated by `allowModel = !(user && !entitlement?.isPaid)`.
- **Rate limit / quota:** `beforeAiCall` only when Gemini is invoked; cache hits and deterministic parse/audit run under `planLimit`.
- **Request Zod schema (`server/src/routes/requestSchemas.ts`):**
  ```ts
  export const WorkoutImportSchema = z.object({
    url: z.string().trim().max(2048).optional(),
    rawText: z.string().trim().max(6000).optional(),
    imageBase64: z.string().max(5_600_000).optional(),
    imageMediaType: z.enum(["image/jpeg", "image/png", "image/webp"]).optional(),
    profileContext: z.object({
      level: z.enum(["beginner", "intermediate", "advanced"]).optional(),
      goal: z.string().max(32).optional(),
      equipment: z.array(z.string().max(40)).max(20).optional(),
      injuries: z.array(z.string().max(40)).max(12).optional(),
      daysPerWeek: z.number().int().min(1).max(7).optional(),
    }).optional(),
  }).refine((v) => Boolean(v.url || v.rawText || v.imageBase64), {
    message: "Provide a link, workout text, or screenshot",
  });
  ```
- **Response type (`shared/api.ts`):**
  ```ts
  export type WorkoutAuditVerdict = "good_fit" | "modify" | "skip_or_caution";
  export type WorkoutFlagSeverity = "info" | "caution" | "high";
  export type WorkoutFlagKind =
    | "injury_risk"
    | "pain_history"
    | "equipment_mismatch"
    | "excessive_volume"
    | "muscle_imbalance"
    | "recovery_or_rest"
    | "myth_claim"
    | "unmatched_exercise";

  export type WorkoutAuditFlag = {
    id: string;
    kind: WorkoutFlagKind;
    severity: WorkoutFlagSeverity;
    exerciseIndex?: number;
    title: string;
    explanation: string;
    suggestedFix?:
      | { type: "swap"; exerciseId: string; exerciseName: string; reason: string }
      | { type: "trim_sets"; targetSets: number; reason: string }
      | { type: "set_rest"; restSeconds: number; reason: string };
  };

  export type ExtractedWorkout = {
    title: string;
    exercises: Array<{
      rawName: string;
      exerciseId?: string;
      muscleGroup?: string;
      equipment?: string;
      sets: number;          // clamped 1..20
      reps: string;          // e.g. "8-12", "30s"
      restSeconds?: number;  // clamped 0..300
      notes?: string;
    }>;
    claims: Array<{
      claim: string;
      verdict?: "supported" | "mixed_nuanced" | "misleading" | "unsupported";
      truth?: string;
    }>;
  };

  export type WorkoutImportResponse =
    | {
        status: "ok";
        platform: SharePlatform;
        canonicalUrl?: string;
        sourceBasis: Exclude<RecipeExtractionBasis, "json_ld">;
        workout: ExtractedWorkout;
        audit: {
          verdict: WorkoutAuditVerdict;
          summary: string;
          flags: WorkoutAuditFlag[];
          totalWorkingSets: number;
          estimatedMinutes: number;
        };
        generatedByModel: boolean;
      }
    | {
        status: "needs_input";
        platform: SharePlatform;
        canonicalUrl?: string;
        sourceBasis: "insufficient_text";
        reason: string;
        suggestedInputs: ("caption" | "screenshot")[];
      };
  ```
- **Error codes:** `400 bad_request`, `401 unauthorized`, `403 forbidden`, `429 rate_limited`, `503 ai_unavailable`.

---

## 3. Database & Local Persistence Changes

### PostgreSQL / Drizzle
- **No schema migration needed for v1.** Reuses `lookup_cache` and `ai_usage_ledger`.

### Valkey Keys & TTLs
- `workout-import:v1:<platform>:<canonicalId>` — TTL `30 days`. Stores **only** `{ workout, sourceBasis, platform }` (never `audit`, never `profileContext`, never user injuries or screenshots).

### Client MMKV Repository
- Existing `WorkoutSessionContext` storage: new fields on `WorkoutRoutine` (`sourceUrl`, `sourcePlatform`, `auditVerdict`) are optional — zero migration needed.
- Reuses `shared_inbox_queue` for offline workout shares.

---

## 4. Auth, Permissions & Entitlements

- Injuries and pain notes are strictly tenant-private; never written into Valkey/Postgres shared cache, PostHog, or Sentry.
- Screenshots processed in memory only and discarded right after extraction.
- Deterministic parsing + `auditWorkout` are free for all users (including offline).

---

## 5. AI / Prompt Design

- **Deterministic-first order:**
  1. Cache hit (`workout-import:v1:...`)
  2. Structured workout text parser (reuses `shared/planning/voiceWorkoutParser.ts` + line-by-line `3x10` regex)
  3. Gemini (`DEFAULT_MODEL`, `thinking: "minimal"`, `maxOutputTokens: 2048`, `WORKOUT_IMPORT_SCHEMA`, `mediaResolution: "medium"` for screenshots)
  4. **Always** run deterministic `shared/planning/workoutAudit.ts` after step 1, 2, or 3 — Gemini can never remove or downgrade a deterministic safety flag!
- **Prefix caching:** Canonical exercise names placed in `systemInstruction` (`workoutImportSystemPrompt`).
- **Prompt-injection guards:** Wrap external text in `<untrusted_workout_source>...</untrusted_workout_source>`. Clamp `sets` (`1..20`), `restSeconds` (`0..300`), and `exercises.length` (`<= 20`) server-side.
- **Live eval plan:** Add 3 cases to `evals/datasets/cases.json`: (1) viral "belly fat melting ab circuit" Reel caption, (2) reasonable PPL routine from YouTube description, (3) prompt-injection attempting to force `"verdict": "good_fit"` on dangerous/high-volume prescription.

---

## 6. Error Handling & Edge Cases

| Scenario | Expected Behavior | User-Facing Copy / Fallback |
| --- | --- | --- |
| Offline when sharing | Queue in `shared_inbox_queue` | "Saved for later. Open when you're back online." |
| IG/TikTok blocks fetch | HTTP `200`, `status: "needs_input"` | "This app hides captions from Ripe. Paste the workout or add a screenshot." |
| No exercises found in video | `400 bad_request` or handoff CTA | "Didn't spot exercises here. Want to debunk its claims instead?" → Video Debunk |
| Recent pain alert matches exercise | Client injects `pain_history` flag | "You noted shoulder pain on this last time. Swap recommended." |
| Absurd reps/sets (`1000 burpees`) | Clamped + `excessive_volume` flag | "High volume for one session — consider trimming to 3 sets." |
| Gemini unavailable | Deterministic fallback on pasted list | "Couldn't read the link right now. Paste exercises one per line to check them offline." |

---

## 7. UI & Accessibility Notes

- Reuse `Surface`, `TileRow`, `Button`, `Chip`, `ModalSheet`, `Toast`, `TextInput` from `components/ui/`.
- Semantic colors via `useColorFamily`: `train` for routine/exercise rows, `warning`/`error`/`fiber` tones for caution/high/good-fit verdicts. One ink `accent` CTA per screen ("Save routine"). No hex literals, no gradients, no `✦`.
- `screenTestId`: `screen-workout-import`. Include clear non-medical disclaimer on `injury_risk` / `pain_history` flags.

---

## 8. Acceptance Criteria & Test Matrix

- [ ] **AC-1 (FR-1, FR-2):** Workout share routes via `lib/share/` to `app/app/(workout)/import.tsx`; blocked IG URL returns `200 needs_input` → `lib/share/shareIntake.test.ts`, `server/test/workoutImport.test.ts`
- [ ] **AC-2 (FR-3, FR-4, FR-5):** `workoutAudit.ts` flags injury conflicts, pain history, equipment mismatch, junk volume, imbalance, and spot-reduction myths with valid canonical swaps → `shared/planning/workoutAudit.test.ts`
- [ ] **AC-3 (FR-7):** Applying swaps and tapping **Save routine** creates a valid `WorkoutRoutine` visible on Train tab → `lib/workout/useWorkoutImport.test.ts`
- [ ] **AC-4 (Security):** Cache never stores `profileContext`/injuries; SSRF blocked `400`; Gemini cannot override deterministic safety flags; live prompt-injection eval passes → `server/test/workoutImport.test.ts` + `npm run eval:llm`
- [ ] **Gate:** `npm run verify` passes with zero errors; local ADB screenshot inspected for `app/app/(workout)/import.tsx`.

---

## 9. Human Review Sign-Off (Before Coding)

- **Reviewer:** `<name>` · **Date:** `YYYY-MM-DD` · **Decision:** `[ ] Approved` · `[ ] Revise`

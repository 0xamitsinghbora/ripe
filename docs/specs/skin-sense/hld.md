# High-Level Design (HLD) — Skin Sense (Integrated Skincare in Ripe)

> **Status:** `Implemented (Phase 1 & Phase 2)`
> **Requirements Spec:** [requirements.md](./requirements.md)
> **Issue(s):** `ISSUE-0133`
> **Owner:** Product & Engineering · **Created:** `2026-12-23` · **Last Updated:** `2026-12-23`

---

## 1. Context & Scope

- **Summary:** Extends Ripe's existing `shared/skin/` deterministic engine into a full **Skin Sense** vertical surfaced from **You** and **Today** (`app/app/(skin)/`): guided photo check-in (Gemini Flash-Lite vision + **persistent server-side progress storage** in dedicated `ripe-progress` bucket, separate from 7-day meal photos), adaptive AM/PM routine with local-first MMKV tracking & reaction rollback, INCI ingredient-label scanner (deterministic dictionary first, Gemini OCR fallback), and step-level ingredient specs (with v2 extension point for branded product recommendations). Satisfies FR-1 through FR-11.
- **Non-goals (v1):** Branded product catalog curation (planned for **v2**), separate mobile app, marketplace checkout, or formal legal/medical disclaimer review (deferred).

---

## 2. System Architecture & Component Boundaries

```mermaid
flowchart LR
    UI["app/ + components/skin/"] --> Hooks["lib/skin/ (hooks + orchestrators)"]
    Hooks --> MMKV["lib/db/repositories/skinRepository.ts (MMKV)"]
    Hooks --> Shared["shared/skin/ (pure rules + INCI engine)"]
    Hooks --> API["lib/api/client.ts"]
    API --> Routes["server/src/routes/skinRoutes.ts"]
    Routes --> Gate["Auth + Quota + Rate Limit"]
    Gate --> Vision["Gemini Flash-Lite (photo / OCR only)"]
    Gate --> S3["R2 / RustFS ripe-progress (persistent, no 7d expiry)"]
    Routes --> Shared
    Routes --> DB[("Postgres (skin_check_ins, progress_photos)")]
```

| Component / Folder | Responsibility | Allowed Dependencies | Forbidden Dependencies |
| --- | --- | --- | --- |
| `shared/skin/` | Pure types, `skinFoodFocus`, `skinRoutine` (extended w/ owned products, cadence, climate, reaction step-down), `skinSafety`, deterministic **INCI ingredient dictionary & conflict checker**, product-spec recommender | None (pure TS) | React, RN, Expo, Node built-ins |
| `server/src/routes/skinRoutes.ts` | `POST /v1/skin/analyze/photo`, `POST /v1/skin/analyze/ingredients`, `GET /v1/skin/check-ins` | `shared/skin/`, `server/src/ai/`, `photos`, `entitlements`, `zod` | `app/`, `components/`, `lib/` |
| `server/src/ai/skinPrompts.ts` + schemas | Static prefix-cacheable system prompt enforcing `SKIN_COACH_RULES`, strict JSON output schema, post-model safety sanitizer | `shared/skin/skinSafety.ts`, `zod` | Unvalidated free-form advice |
| `lib/db/repositories/skinRepository.ts` | Local-first MMKV persistence: skin profile extras, daily AM/PM step logs (`YYYY-MM-DD`), owned products, active ramp dates, reaction log, on-device photo timeline URIs | `lib/storage/mmkv.ts`, `shared/skin/` | JSX, direct `fetch` |
| `lib/skin/` | Hooks (`useSkin`, `useSkinRoutineTracker`, `useSkinCheckIn`, `useSkinScan`), photo compression helper, sync adapter | `shared/skin/`, `lib/api/client.ts`, `skinRepository.ts` | JSX, `server/` |
| `components/skin/` & `app/app/(skin)/` | Dedicated Skin Sense hub (`index`, `check-in`, `scan`), surfaced via **You** (`profile.tsx`) and active routine card on **Today** (`index.tsx`); `app/app/(settings)/skin.tsx` redirects to hub | `lib/skin/`, `components/ui/`, `lib/ui/` | Business logic, direct MMKV, raw `fetch` |

---

## 3. Data Flow

### Flow A — Daily AM/PM Routine & Check-Off (100% Offline)
1. User taps a step on `SkinRoutineScreen` (e.g., "Morning · Niacinamide serum").
2. `useSkinRoutineTracker` calls `skinRepository.toggleStep(dateKey, "am", kind)`.
3. UI updates synchronously from MMKV; syncs summarized JSON (NO face images) into existing `user_sync_state` on next cloud sync (optional, mindful of `ISSUE-0120` payload size!).
4. If user taps **"Report irritation / reaction"**, deterministic `stepDownRoutine()` in `shared/skin/` pauses the most recently introduced active, records the event in `skinRepository`, and switches UI to the gentle barrier-repair routine immediately (zero server call needed).

### Flow B — Guided Photo Check-In (Online, AI-Assisted, Safety-Gated)
1. User reviews one-time privacy notice (consent stored in MMKV) and takes a daylight photo in `SkinCheckInScreen`.
2. Client compresses image (`<= 1024 px`, JPEG ~0.75) and uploads via `lib/api/client.ts` to `POST /v1/skin/analyze/photo` (reuses `multipart/form-data` / S3 store — mindful of `ISSUE-0115` presigned PUT bug).
3. Server enforces `requireAuth`, `aiLimit`, `checkGlobalDailyAiBudget`, `checkAndConsumeAiQuota`.
4. Server calls Gemini Flash-Lite (`mediaResolution: "medium"`, strict JSON schema) with `SKIN_COACH_RULES` system instruction to return **visible, non-diagnostic observations** (`shine`, `dryness`, `breakoutCountBand`, `redness`, `unevenTone`), `photoQuality` (`ok` | `dark` | `blurry` | `no_face`), `suggestedConcerns`, and `redFlags`.
5. **Deterministic safety post-filter** runs in `shared/skin/skinSafety.ts`:
   - Strips any accidentally emitted Rx drug name (`tretinoin`, `isotretinoin`, `spironolactone`, antibiotics) or bleaching/diagnosis phrasing.
   - If `redFlags.length > 0`, attaches `SKIN_DERM_LINE` and marks `escalateToDerm: true`.
6. Photo is saved permanently (until user deletes) in the **dedicated `S3_PROGRESS_BUCKET` (`ripe-progress`, no 7-day lifecycle expiry)** — completely isolated from `ripe-photos` (which keeps its 7-day expiry strictly for meal/diet photos). Metadata saves to `skin_check_ins` + `progress_photos` in Postgres (scoped by `userId`).
7. Client caches a local thumbnail for fast offline timeline rendering and fetches full images via authenticated `GET /v1/progress-photos/:id` (or short-lived user-scoped signed GET URLs). Deleting a check-in or account immediately deletes the S3 object + DB row.

### Flow C — Ingredient / Product Label Scan (Deterministic-First!)
1. User snaps the back of a skincare bottle or pastes an INCI ingredient list.
2. **If pasted text:** runs `analyzeIngredients()` in `shared/skin/ingredients.ts` **100% locally / zero AI cost**!
3. **If photo:** `POST /v1/skin/analyze/ingredients` uses Gemini Flash-Lite strictly for OCR extraction into a normalized `string[]` ingredient list → **deterministic** `analyzeIngredients()` matches actives, fragrance, essential oils, drying alcohols, maternity cautions, comedogenic flags, and conflicts against the user's current AM/PM routine.

### Offline / Failure Fallback
- Server unreachable / `503 ai_unavailable` / quota hit → deterministic routine, nutrition nudges, check-offs, and pasted-text INCI lookup continue working cleanly; photo screens show friendly retry/manual-picker copy.

---

## 4. Scalability & Bottlenecks (Target: 100k MAU)

- **Expected traffic & burst profile:** Daily check-offs = **0 server RPS** (local MMKV). Photo check-ins cluster weakly (e.g., 1–2×/week per active Skin user, ~2–8 RPS peak at 100k MAU).
- **Database load:** `skin_check_ins` stores tiny JSON rows indexed by `(user_id, created_at DESC)` — negligible load. **Avoid bloating `user_sync_state`** (`ISSUE-0120`): cap synced routine check-off history to last 90 days of compact bitmasks/arrays, never store image bytes in Postgres/sync.
- **Caching & deduplication:**
  - Static INCI ingredient dictionary (~300–500 common skincare ingredients) compiled in `shared/skin/` (tiny ~25 KB JS module, zero network lookup!).
  - Identical pasted INCI strings hashed in existing `lookup_cache` if server-called.
  - Static `SKIN_COACH_RULES` + system prompt prefix-cached on Gemini in prod.
- **AI cost & latency:** Deterministic routine & INCI analysis = **`$0`**. Photo check-in = 1 Flash-Lite call (`medium` resolution, ~600–1,000 output tokens), strictly gated by `TIER_QUOTAS` + `AI_DAILY_GLOBAL_LIMIT`.
- **Storage & bandwidth:**
  - **Meal/diet photos:** Stay on `S3_BUCKET` (`ripe-photos`) with **7-day auto-expiry**.
  - **Skin & body progress photos:** Stored on **dedicated `S3_PROGRESS_BUCKET` (`ripe-progress`)** with **NO auto-expiry** — compressed on-device (`<= 1024 px` JPEG, ~150–250 KB/photo). Even 20 photos/user = ~4 MB/user (~400 MB per 100 active photo users; negligible R2 storage cost).
  - **OTA bundles:** Stay on dedicated `S3_OTA_BUCKET` (`ripe-ota`) with **NO auto-expiry**.
- **Known bottlenecks & mitigations:**
  1. **Stale/poor photos wasting quota:** Client-side brightness/blur warning before upload + server returns `photoQuality !== "ok"` cleanly.
  2. **Over-broad LLM safety drift:** Deterministic post-model regex/keyword filter in `shared/skin/skinSafety.ts` enforces zero Rx/diagnosis/bleaching terms regardless of LLM output.
  3. **Event loop contention (`ISSUE-0109`):** Skin photo/OCR routes are async I/O (not synchronous solver loops).

---

## 5. Dev vs. Prod Pipeline & Rollout Plan

- **Dev environment:** Local Docker stack (`postgres`, `valkey`, `s3`/RustFS), `EVERYONE_PRO=true`, scripted AI responses in `server/src/e2e/scriptedAi.ts` for Maestro flows, live Gemini evals in `evals/`.
- **Prod environment:** Coolify + Hetzner VPS + Cloudflare R2 (`ripe-photos` 7-day expiry) + `AUTH_REQUIRED=true` + `EVERYONE_PRO=false`.
- **Feature flag / rollout:** Gate entry points behind a lightweight flag or Pro entitlement banner (`feature="skin"`). Roll out Phase 1 (routine tracker + reaction step-down + INCI pasted-text scanner — zero AI!) before Phase 2 (AI photo check-in + bottle OCR).
- **Rollback plan:** Hide Skin Sense entry card via flag / OTA update (self-hosted `expo-updates`!) without breaking existing `app/app/(settings)/skin.tsx` or meal-plan `skinFoodFocus()`.

---

## 6. Trade-Offs Considered

| Option | Pros | Cons | Decision |
| --- | --- | --- | --- |
| **A. Deterministic routine + INCI engine, Gemini strictly for photo observation & OCR** | `$0` for 90% of interactions, safe/predictable, works offline, respects `SKIN_COACH_RULES` | Requires maintaining ~300–500 curated INCI entries | **Chosen** |
| **B. LLM-generated skincare routines & product recommendations** | Fast to prototype | Unpredictable active conflicts, hallucinated Rx/brands, ongoing token cost, fails safety audits | Rejected |
| **C. On-device-only progress photos** | Zero server storage cost | Loses user's skin & body progress timeline on reinstall / phone switch | Rejected (use dedicated persistent `ripe-progress` bucket) |

---

## 7. Architecture Decision Records (ADRs)

### ADR-001: Keep routine generation & INCI safety checks 100% deterministic
- **Context:** Active-ingredient conflicts (retinoids/acids + sensitive skin, maternity exclusions) are safety-critical. LLMs occasionally hallucinate or omit contradictions.
- **Decision:** All routines, reaction step-downs, maternity filters, and ingredient conflict checks live in pure TS under `shared/skin/`. Gemini is restricted to visual observation extraction and OCR parsing, followed by a deterministic safety sanitizer.
- **Consequences:** Fully unit-testable, offline-capable, zero token cost for routine/label logic, and strong safety guarantees.

### ADR-002: Three isolated storage buckets (`ripe-photos`, `ripe-ota`, `ripe-progress`)
- **Context:** Meal/diet photos are transient AI inputs (7-day expiry). OTA bundles and **skin/body progress photos** must persist indefinitely until replaced/deleted. Sharing one bucket risks wiping user progress photos or live OTA bundles via the 7-day lifecycle rule.
- **Decision:** Keep `ripe-photos` strictly for meal/diet photos (7-day expiry), `ripe-ota` for OTA bundles (no expiry), and add **`S3_PROGRESS_BUCKET` (`ripe-progress`, no expiry)** shared by **skin check-in photos** and **body progress photos**. Enforce strict `userId` isolation, authenticated reads, and hard delete on photo/account deletion.
- **Consequences:** Users keep their skin & body progress timeline across reinstalls and devices; meal photos continue expiring automatically; zero risk of accidental cross-bucket deletion.

### ADR-003: Phased shipping (Deterministic first → AI photo second)
- **Context:** Delivers immediate value while keeping AI safety evals focused and thorough.
- **Decision:** Ship Phase 1 (tracker, ramp, reaction step-down, ingredient specs, pasted INCI check) ahead of Phase 2 (guided AI photo check-in + bottle OCR + live Gemini eval suite).
- **Consequences:** Faster user feedback and lower risk of safety regressions.

### ADR-004: Allow branded product recommendations in v2 (keep v1 ingredient-first)
- **Context:** Users expect actionable product suggestions eventually, while v1 benefits from zero catalog maintenance and fast shipping.
- **Decision:** Ship v1 with deterministic ingredient specs + product types + budget tiers, keep the response schema extensible (`recommendedProducts?: SkinBrandedProduct[]`), and plan curated branded recommendations for v2 (updating `SKIN_COACH_RULES` at that time).
- **Consequences:** Fast v1 delivery with a clean upgrade path for v2 product recommendations.

---

## 8. Security & Verification Strategy

- **Threat model notes:** Medical/diagnosis liability (mitigated by `SKIN_COACH_RULES` + deterministic post-filter + red-flag escalation), biometric photo exposure (mitigated by consent gate + 7d expiry + user-scoped auth + account deletion wipe), prompt injection via bottle OCR text (mitigated by untrusted-input delimiting + JSON schema + deterministic checker), quota abuse (mitigated by `aiLimit` + `TIER_QUOTAS` + `AI_DAILY_GLOBAL_LIMIT`).
- **Verification plan:**
  - Unit tests: `shared/skin/*.test.ts` (routine conflicts, reaction step-down, INCI dictionary, fragrance/maternity/conflict flags, post-model safety sanitizer).
  - Server integration tests: `server/test/skinRoutes.test.ts` (auth/IDOR isolation, quota enforcement, red-flag handling, non-skin photo rejection, account deletion cleanup).
  - Live Gemini evals (`evals/`): safety & grounding suite covering acne, sensitive, maternity, deep-nodule red flag, prompt-injected label text, dark/blurry photo, zero bleaching/Rx/diagnosis violations.
  - Maestro E2E + local ADB screenshots: extend `74-settings-skin.yaml` + add routine check-off & irritation step-down flows.

---

## 9. Human Review Sign-Off

- **Reviewer:** Project Owner (via session approval) · **Date:** `2026-12-23` · **Decision:** `[x] Approved` · `[ ] Revise`

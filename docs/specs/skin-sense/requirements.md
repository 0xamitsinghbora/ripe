# Requirements Spec — Skin Sense (Integrated Skincare in Ripe)

> **Status:** `Implemented (Phase 1 & Phase 2)`
> **Origin:** Transferred and expanded from `docs/skin-sense/TODO.md` (photo/condition check-in, skincare routine, product suggestions)
> **Issue(s):** `ISSUE-0133` (see `docs/issues/TRACKER.md`)
> **Owner:** Product & Engineering · **Created:** `2026-12-23` · **Last Updated:** `2026-12-23`
> **Related Docs:** [HLD](./hld.md) · [LLD](./lld.md)

---

## 1. Problem & Goal

- **Problem statement:** Ripe already connects nutrition to skin health at a basic level (`shared/skin/skinFood.ts`, `shared/skin/skinRoutine.ts`, `app/app/(settings)/skin.tsx`, `OnboardingSkin.tsx`), where users pick static concern tags and get a generic AM/PM product-type routine. Users wanting holistic skin care still have to leave Ripe for separate apps to track skin progress from photos, check off daily AM/PM steps safely, detect conflicting actives, or figure out which skincare products/ingredients match their skin type and budget.
- **Target user / segment:** Existing Ripe users (Android & iOS; India-first pricing/climate + global) who select skin concerns during onboarding or Settings → Skin. Core concern editing & nutrition nudges stay **free**; AI photo check-ins, advanced routines, daily tracking, and product/ingredient matching sit behind **Ripe Pro** (with limited free preview/quota).
- **Proposed outcome:** Integrate **Skin Sense** directly into Ripe as a first-class skincare module built on top of the existing `shared/skin/` foundation (moved out of buried Settings into its own hub surfaced on **You** and **Today**):
  1. **Photo check-in & visible observations** — guided daylight selfie/area capture producing non-diagnostic visual observations (oiliness/shine, dryness/flaking, visible breakouts, redness, uneven tone), red-flag screening, and **server-backed progress timeline** (stored in a dedicated progress bucket with no 7-day expiry, separate from meal photos).
  2. **Adaptive AM/PM skincare routine** — extends deterministic `skinRoutine()` with daily step check-offs, patch-test & 2-week ramp scheduling, conflict protection, and climate/maternity/cycle adjustments.
  3. **Smart product & ingredient suggestions** — v1 matches product categories/ingredients + budget tiers; **curated branded product recommendations are planned for v2** (explicitly *not* banned long-term). Plus an ingredient-label scanner checking fragrance, maternity safety, irritation, and active conflicts.
- **Out of scope (v1):**
  - Branded product catalog & editorial curation (planned for **v2** — keep data model & UI ready for it, do not permanently forbid it).
  - Medical diagnosis of skin diseases or prescription recommendations.
  - Dermatologist teleconsultation booking or marketplace checkout.
  - Standalone separate mobile app (lives inside Ripe).
  - Sponsored/affiliate product rankings that distort safety/evidence ordering.
  - Formal legal/medical disclaimer review (deferred until pre-launch).

### Existing Ripe Foundation (Reuse, Do Not Rebuild)
- `shared/skin/skinFood.ts` — `SKIN_CONCERN_COPY`, `skinFoodFocus()`, `isLiquidMilkFood()`
- `shared/skin/skinRoutine.ts` — deterministic `skinRoutine()` with safety conflict rules (`sensitive` strips actives, 1 PM active max, `oily+dry` combination rule, `maternity` swaps SA/BP for azelaic acid, max 4 AM/PM steps)
- `shared/skin/skinSafety.ts` — `SKIN_DERM_LINE`, `SKIN_RED_FLAGS`, `SKIN_COACH_RULES`, `shouldMentionPcosForAcne()`
- `lib/skin/useSkin.ts`, `components/skin/{SkinConcernPicker,SkinRoutineCard}.tsx`, `app/app/(settings)/skin.tsx`, `components/onboarding/steps/basics/OnboardingSkin.tsx`
- Existing Maestro tests: `.maestro/audit/74-settings-skin.yaml`, `.maestro/audit/75-onboarding-skin-skip.yaml`

---

## 2. Functional Requirements

| ID | Priority | Requirement | Affected Layer |
| --- | --- | --- | --- |
| FR-1 | Must | **Skin profile & concern management:** Preserve and extend existing concern picker (`acne`, `oily`, `dry`, `dull`, `pigmentation`, `sensitive`) with optional Fitzpatrick/tone band (for sunscreen/pigmentation nuance), climate/humidity hint (auto from region or user override), sensitivity/fragrance preference, and current products already owned. | `shared`, `lib`, `app` |
| FR-2 | Must | **Guided photo check-in (non-diagnostic):** Capture face/zone photos via `expo-camera` / `expo-image-picker` with lighting & framing hints. Store in a **dedicated progress-photos S3/R2 bucket (`S3_PROGRESS_BUCKET` / `ripe-progress`, no 7-day expiry — separate from 7-day meal photos!)** so skin & body progress photos persist across devices until deleted by the user. Return structured **visual observations**, confidence score, matched concern suggestions, and red-flag triage (`SKIN_RED_FLAGS`). | `shared`, `server`, `lib`, `components`, `app` |
| FR-3 | Must | **Safety & red-flag escalation:** If the user reports or the photo flags deep painful lesions, rapid changes, spreading rash, bleeding/changing mole, or >3 months without improvement, surface `SKIN_DERM_LINE` prominently and halt active-ingredient recommendations for that concern. Never recommend prescription medicines or diagnose conditions. | `shared`, `server`, `components` |
| FR-4 | Must | **Adaptive AM/PM routine builder:** Extend deterministic `skinRoutine()` (never LLM-only!) to generate a max-4-step AM / max-4-step PM routine honoring all existing conflict rules (`sensitive`, `maternity`, 1 PM active, sunscreen always last in AM), plus **already-owned products** and **weekly active cadence** (e.g., alternate-night exfoliation). | `shared`, `lib`, `components` |
| FR-5 | Must | **Daily routine tracker & safe ramp:** Local-first MMKV AM/PM step check-offs, gentle streak/consistency view (no guilt framing), **2-week ramp / patch-test reminder** when introducing a new active, and reaction logging ("stung / broke out / felt dry") that deterministically steps down or pauses the suspected active. | `shared`, `lib`, `components`, `app` |
| FR-6 | Must | **Ingredient & product suggestions:** For each routine step, v1 recommends **target active/ingredient specs + texture + "avoid" list + budget tier** (India INR / global). Data model keeps an optional slot for **branded product recommendations in v2** (do not hard-ban branded recommendations permanently). | `shared`, `server`, `lib`, `components` |
| FR-7 | Should | **Skincare ingredient-label scanner:** Reuse Ripe's existing label/camera capture UX to OCR/parse INCI ingredient lists from product photos. Deterministically flag fragrance, drying alcohols, essential oils, pregnancy-caution actives (retinoids, high-% salicylic acid), and conflicts with the user's current AM/PM routine. | `shared`, `server`, `lib`, `app` |
| FR-8 | Should | **Skin-meal & cycle cross-insights:** Keep nutrition nudges tied to `skinFoodFocus()` and connect existing cycle tracking (`ISSUE-0093`/`0094`) with gentle observational notes (e.g., pre-period oiliness/breakouts) without claiming causation. | `shared`, `lib`, `components` |
| FR-9 | Must | **Server-backed progress journal (skin & body):** Persist compressed progress photos (skin check-ins & body progress photos) in the dedicated `ripe-progress` bucket (no 7-day auto-expiry) with user-scoped retrieval and side-by-side comparison over 2–12+ weeks. Meal/diet photos stay strictly on the 7-day `ripe-photos` expiry rule. | `server`, `lib`, `components` |
| FR-10 | Must | **Offline-first graceful degradation:** Existing concern editing, deterministic `skinRoutine()`, daily AM/PM check-offs, and INCI rule lookup work fully offline via MMKV + `shared/skin/`. Photo analysis and OCR fail cleanly with retry messaging when offline or quota-limited. | `lib`, `components` |
| FR-11 | Must | **First-class navigation (out of Settings):** House Skin Sense in a dedicated hub (`app/app/(skin)/`), surfaced prominently via a **Skin Sense card on the `You` tab** (`app/app/(tabs)/profile.tsx`) and a compact **AM/PM routine summary card on `Today`** (`app/app/(tabs)/index.tsx`) whenever ≥1 skin concern is active. *(Note: legacy `app/app/(settings)/skin.tsx` shim was removed in `21dec66`; `74-settings-skin.yaml` routes directly to `/app/(skin)`.)* | `app`, `components` |

### User Flows & Edge Cases
- **Happy path:** Onboarding or Settings → Skin → optional guided photo check-in → confirm/adjust suggested concerns → view deterministic AM/PM routine (with conflict & ramp guidance) → inspect step-level product/ingredient matches or scan a bottle label → check off AM/PM steps daily.
- **Poor lighting / blurry / occluded / non-face photo:** Server returns `not_skin_photo` / low-confidence guidance requesting retaking in natural light without wasting the user's quota on bad captures where possible.
- **Pregnancy / breastfeeding (`maternityOf`):** Always swaps SA/BP/retinoids out, adds `MATERNITY_NOTE`, and flags caution on scanned bottles.
- **Sensitive + acne/pigmentation:** `sensitive` strips all actives deterministically and prioritizes barrier repair + fragrance-free SPF.
- **Bad reaction logged:** User taps "My skin feels irritated" → pauses the most recently introduced active, reverts to gentle barrier routine, and shows patch-test/dermatologist guidance.
- **Duplicate taps / timezone rollover:** Check-offs keyed by local `YYYY-MM-DD` day bucket (no midnight drift or duplicate entries).
- **Entitlement & quota behavior:**
  - Free: Edit concerns, nutrition nudges (`skinFoodFocus`), basic product-type view / teaser, limited lifetime/daily photo check-ins (respecting `TIER_QUOTAS` when `EVERYONE_PRO=false`).
  - Ripe Pro: Full adaptive routine tracker, side-by-side progress timeline, routine-aware ingredient scanner, full photo check-in quota.

---

## 3. Non-Functional Requirements (NFRs)

Reference baseline targets in [`docs/architecture/HLD.md`](../architecture/HLD.md) (100k MAU).

| Category | Target / Constraint | Notes |
| --- | --- | --- |
| **Scale** | Up to 100k MAU; morning (7–9 AM) and evening (9–11 PM) routine bursts | Daily check-offs are 100% local MMKV (zero burst RPS). Photo checks bounded by quota. |
| **Latency** | Deterministic routine/INCI check `< 20 ms` · Photo check-in p95 `< 6 s` · Label scan p95 `< 5 s` | Match existing photo/label SLOs. |
| **Availability** | Routine, check-offs, and nutrition nudges work 100% offline | AI photo check-in degrades gracefully to manual concern selection. |
| **AI Cost Budget** | Photo check-in: 1 Gemini Flash-Lite vision call (`medium` resolution, structured JSON). Label scan: deterministic INCI lookup first; Gemini only for OCR/unknown ingredient parsing. | Tracked under `ai_usage_ledger`, `TIER_QUOTAS`, and `AI_DAILY_GLOBAL_LIMIT`. |
| **Privacy & Data Minimization** | Meal/diet photos auto-expire in 7 days (`ripe-photos`). **Skin & body progress photos persist in dedicated `ripe-progress` bucket** until user deletes an individual photo or their account (strict `userId` isolation, never public URLs). | Never use user progress photos for model training. |
| **Performance (Mobile)** | Compressed upload (`<= 1024 px` JPEG); virtualized journal list if >12 entries; zero extra work on Today tab cold start. | Respect mid-range Android budget (`ISSUE-0122`, `ISSUE-0131`). |
| **Observability** | Consent-gated PostHog events (`skin_photo_checked`, `skin_routine_step_logged`, `skin_product_scanned`, `skin_reaction_logged`) + Sentry tags. | Never log photo bytes, base64, raw face URLs, or full personal notes. |

---

## 4. Business Constraints

- **Monetization / tier gating:** Reuse `shared/pricing/catalog.ts` Pro gate (`feature="skin"` already exists in `ProUpgradeBanner`!). Do not create a separate subscription SKU in v1.
- **Regional / cultural rules:** India-first (humid/monsoon vs dry winter, UV index/SPF emphasis, budget tiers matching INR affordability, realistic Indian ingredient availability like niacinamide/azelaic acid/zinc/ceramides; zero fairness/skin-whitening claims!).
- **Platform parity:** Android & iOS via `expo-camera` / `expo-image-picker` (existing permissions). Local Android ADB verification only.
- **Dev vs. Prod separation:** Works cleanly under `EVERYONE_PRO=true` (dev) and `EVERYONE_PRO=false` (prod with `AUTH_REQUIRED=true`).
- **Dependencies:** **Zero new npm dependencies** expected (reuses existing camera, image manipulator, MMKV, Gemini SDK, S3/R2, Drizzle).

---

## 5. Security & Safety Requirements

- [x] **Non-medical compliance:** UI copy and AI system prompts enforce `SKIN_COACH_RULES` — zero diagnosis, zero prescription advice, zero "clear skin in X days", zero skin-lightening/bleaching claims.
- [x] **Authentication & IDOR:** All server skin check-in & photo endpoints require `requireAuth` (when `AUTH_REQUIRED=true`), scope every row by `userId`, and delete skin records + photos on account deletion.
- [x] **Rate limiting & AI quotas:** Apply `aiLimit` + `checkAndConsumeAiQuota` + `globalDailyAiBudget` on photo analysis & OCR routes.
- [x] **Input validation & image bounds:** Strict MIME allowlist (`image/jpeg`, `image/png`, `image/webp`), magic-byte & max size check, Zod schemas with strict output bounds.
- [x] **Prompt-injection & untrusted content:** Delimit user notes and OCR ingredient text as untrusted data; validate Gemini JSON strictly via `server/src/ai/schemas.ts`; never allow prompt output to override deterministic safety filters (`maternity`, `sensitive`, red flags).
- [x] **Automatic backup & deletion:** All Skin Sense data (`skin_routine_logs_v1`, `skin_owned_products_v1`, `skin_reactions_v1`, `skin_paused_actives_v1`, `skin_profile_extras_v1`) syncs automatically with cloud sync; skin & body progress photos auto-backup to `ripe-progress` (no opt-in toggle). Explicit "Delete" control on check-ins/photos and `DELETE /v1/progress-photos/:id`.
- [x] **App permissions:** Reuses existing camera & photo-library permissions (no new OS permissions).

---

## 6. Measurable Success Criteria

| Metric | Baseline | Target | Measurement Source |
| --- | --- | --- | --- |
| Skin concern adoption (users with ≥1 concern set) | Current baseline | +25% post-launch | PostHog (`skin_concerns_set`) |
| 7-day AM/PM routine check-off retention | 0% (no tracker) | ≥ 30% of Pro skin users | PostHog (`skin_routine_step_logged`) |
| Photo check-in completion (valid photo → observations) | 0% | ≥ 85% valid rate (≤ 15% retake) | PostHog + server logs |
| Red-flag / safety compliance on live Gemini eval | N/A | **100%** pass (0 diagnoses, 0 Rx drugs, 0 bleaching claims) | `evals/` live Gemini suite |
| Label scanner conflict detection accuracy | N/A | ≥ 95% on golden INCI fixtures | `shared/skin/*.test.ts` |

---

## 7. Decisions Confirmed & Future Follow-Ups

- [x] **Branded product recommendations:** **Allowed (planned for v2)** — v1 ships ingredient specs + product types + budget tiers; keep the data contract & UI ready for curated branded recommendations in v2 (update `SKIN_COACH_RULES` in `shared/skin/skinSafety.ts` when v2 ships).
- [x] **Progress photo retention:** **Server-stored with NO 7-day expiry** in a dedicated `S3_PROGRESS_BUCKET` (`ripe-progress`) shared by **skin & body progress photos**. Keep the **7-day expiry strictly on `ripe-photos` (meal/diet photos only)**.
- [x] **Navigation placement:** Moved out of buried Settings into `app/app/(skin)/`, surfaced via a **Skin Sense card on `You`** (`profile.tsx`) + a compact **AM/PM check-off card on `Today`** (`index.tsx`) when ≥1 concern is set (no 5th bottom tab needed right now).
- [x] **Legal / medical disclaimer review:** **Deferred** — not a blocker for v1 spec or implementation (revisit before public launch if needed).

---

## 8. Human Validation (Mandatory Before HLD / Implementation)

> **Hard gate:** Do **not** begin implementation or alter `shared/skin/`, `server/`, or `app/` code until a human signs off below.

- **Reviewer:** Project Owner (via session approval)
- **Decision:** `[x] Approved` · `[ ] Approved with changes` · `[ ] Needs revision`
- **Date:** `2026-12-23`
- **Notes / Constraints Confirmed:** Phase 1 approved first (deterministic routine tracker, 2-week ramp & reaction step-down, INCI dictionary & offline pasted-text scanner, product specs, dedicated `(skin)` hub + `You` and `Today` cards). Phase 2 (persistent `ripe-progress` bucket, Drizzle migration, `/v1/skin/*` API, Gemini photo check-in + OCR, progress timeline, and live evals) follows on top of Phase 1.

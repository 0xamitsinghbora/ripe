# ISSUE-0133 — Skin Sense (Integrated Skincare Module)

- **Status:** `in_progress` *(Phase 1 & 2 code complete; pending local ADB visual check & PR merge)*
- **Priority:** `P2`
- **Persona:** Users with skin concerns (Android & iOS)
- **Specs:** [`docs/specs/skin-sense/requirements.md`](../specs/skin-sense/requirements.md) · [`hld.md`](../specs/skin-sense/hld.md) · [`lld.md`](../specs/skin-sense/lld.md)
- **Branch:** `feat/skin-sense`

## Summary
Integrate **Skin Sense** directly into Ripe as a dedicated hub (`app/app/(skin)/`) surfaced from **You** and **Today**.

## Phased Delivery
- **Phase 1 (complete):**
  - Extended deterministic `skinRoutine()` (owned products, weekly cadence, climate hint, `stepDownRoutine()` reaction rollback)
  - `sanitizeSkinObservation()` post-model safety filter in `shared/skin/skinSafety.ts`
  - Curated offline INCI dictionary & `analyzeIngredients()` conflict/maternity/fragrance checker (`shared/skin/ingredients.ts`)
  - Step-level ingredient specs & budget tiers (`shared/skin/productSpecs.ts`)
  - MMKV repository (`lib/db/repositories/skinRepository.ts`) + hooks (`useSkin`, `useSkinRoutineTracker`, `useSkinScan`)
  - Dedicated `app/app/(skin)/` hub (`index`, `scan`), `You` tab card, compact `Today` AM/PM check-off card, and redirect from `app/app/(settings)/skin.tsx`
- **Phase 2 (complete):**
  - Dedicated `S3_PROGRESS_BUCKET` (`ripe-progress`, no expiry) + `progress_photos` & `skin_check_ins` Drizzle migration
  - `/v1/skin/analyze/photo`, `/v1/skin/analyze/ingredients` (OCR), `GET/DELETE /v1/skin/check-ins`, `GET /v1/progress-photos/:id`
  - Guided photo check-in UI + consent sheet + server-backed progress timeline
  - Live Gemini safety/grounding eval suite

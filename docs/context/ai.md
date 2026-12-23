# Context: Gemini AI, Prompts, Quotas & Live Evals

Load this file when modifying prompts, Gemini models/settings, AI-backed routes, cost controls, or eval suites.

## Key Files
- AI client & models: `server/src/ai/model.ts`, `server/src/ai/gemini.ts`, `server/src/ai/parseModelJson.ts`, `server/src/ai/context.ts`
- Prompts & JSON schemas: `server/src/ai/prompts.ts`, `server/src/ai/schemas.ts`, `server/src/ai/menuScan.ts`
- Coach helpers: `server/src/ai/coachTemplates.ts`, `server/src/ai/coachAnswer.ts`
- Offline batch helper: `server/src/ai/multiKeyBatcher.ts` (`server/keys.env`, gitignored)
- Quotas & usage ledger: `server/src/services/entitlements.ts`, `shared/pricing/catalog.ts`
- Scripted E2E fake AI: `server/src/e2e/scriptedAi.ts` *(used only for Maestro UI E2E, never for AI quality evals)*
- **Live evals:** `server/scripts/eval-photos/` (`npm --prefix server run eval:photos`) + `evals/` (`evals/README.md`, `evals/rubric.md`, `evals/run.ts`)

## Models & Defaults (`server/src/ai/model.ts`)
- **Text default (`AI_MODEL`):** `gemini-3.5-flash-lite` with `DEFAULT_TEXT_THINKING = "minimal"` (prevents expensive output-billed reasoning tokens).
- **Photo default (`AI_PHOTO_MODEL`):** `gemini-3.5-flash-lite` with `DEFAULT_PHOTO_MEDIA_RESOLUTION = "medium"` (~560 tokens/image).
- **Deterministic rule:** Meal plans, swaps, workout plans, progression, TDEE recalibration, and macro/micro math **never** call Gemini. AI never invents nutrition numbers — foods resolve through FDC / India food tables (`server/src/food/`).

## LLM-Backed Routes & Deterministic-First Order
| Route | Pre-Model Gate | Prompt / Parser |
| --- | --- | --- |
| `POST /v1/analyze/photo` & `/photo-key` | Photo hash dedupe (`check-hash`) | `photoSystemPrompt` (catalog prefix-cached) + `photoUserPrompt` |
| `POST /v1/analyze/menu` | Pro entitlement required | `menuScanSystemPrompt` + `menuScanUserPrompt` + `readMenuScan` |
| `POST /v1/analyze/text` | Food lookup + `allowModel` flag | `foods.analyzeText` |
| `POST /v1/analyze/correct` | Rule-based edit parser | `correctionPrompt` (logs to `meal_corrections`) |
| `POST /v1/coach/ask` | `tryCoachTemplate` (off-topic, TDEE FAQ, water/period/sodium, free summary) | `coachSystemPrompt` + `coachUserPrompt` + `readCoachAnswer` |
| `POST /v1/workout/voice/parse` | `parseVoiceWorkoutTranscript` + response cache | `voiceWorkoutSystemPrompt` + `voiceWorkoutUserPrompt` |
| `POST /v1/plans/constraints/parse` | `parsePlanConstraintNote` + response cache | `planConstraintsPrompt` |
| `POST /v1/plans/meal/recipe`, `/craving`, `/import-url`, `/prep/batch` | Prebuilt library → Valkey/Postgres cache → SSRF-safe fetch | `services/recipes.ts` |
| `POST /v1/products/check`, `/swaps`, `/nutrition/checkin/narrate` | Cache + Pro gate (narration) | `services/productSwaps.ts`, `checkInNarrativePrompt` |

## Cost Controls & Prompt Caching
- Put **static instructions and reference catalogs** in `systemInstruction` (never inside per-request user text) so Gemini implicit prefix caching hits.
- Always set `schema` and `maxOutputTokens` to avoid runaway JSON loops.
- Every model call flows through `beforeAiCall`: auth → `aiLimit` (30/hr/IP) → `checkGlobalDailyAiBudget` (`AI_DAILY_GLOBAL_LIMIT`) → `checkAndConsumeAiQuota` (`TIER_QUOTAS`).
- Token usage is recorded in `ai_usage_ledger` and PostHog (`ai_call_completed` / `ai_call_failed`).

## Live Gemini Evals (Mandatory for Prompt/Model Changes)
- **Never** evaluate LLM quality with mocks or scripted fakes. Quality evals run against **live Gemini** (`GEMINI_API_KEY` from `server/.env`).
- Meal photo changes: run `npm --prefix server run eval:photos` and compare against `server/scripts/eval-photos/results/`.
- Coach, text meal, correction, menu scan, voice workout, recipe, and prompt-injection changes: run `npx tsx evals/run.ts` (see [`evals/README.md`](../../evals/README.md) & [`evals/rubric.md`](../../evals/rubric.md)).
- Always test prompt-injection resistance on any route that passes untrusted text, URLs (`import-url`), or images (menu/plate notes) into Gemini.

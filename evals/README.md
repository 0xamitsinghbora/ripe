# Live Gemini Evals (`evals/`)

Quality, safety, grounding, and prompt-injection evaluation suite for Ripe's **live Gemini** features.

> **No mocked LLM evals:** Mocked replies cannot measure accuracy, hallucination, grounding, or prompt-injection resistance. Every runner here requires a **live `GEMINI_API_KEY`** (or a live API server backed by Gemini). If the key is missing, the runner exits non-zero instead of faking a pass.

---

## 1. Suite Coverage

| Feature / Route | Runner | Dataset |
| --- | --- | --- |
| **Meal Photo Analysis** (`/v1/analyze/photo`) | `npm run eval:photos` (wraps `server/scripts/eval-photos/run.ts`) | `server/test/fixtures/plates/` |
| **Coach Q&A** (`/v1/coach/ask`) | `npm run eval:llm` | `evals/datasets/cases.json` |
| **Text Meal Parsing** (`/v1/analyze/text`) | `npm run eval:llm` | `evals/datasets/cases.json` |
| **Meal Corrections** (`/v1/analyze/correct`) | `npm run eval:llm` | `evals/datasets/cases.json` |
| **Restaurant Menu Scan** (`/v1/analyze/menu`) | `npm run eval:llm` *(text-menu probe in starter dataset; real menu images via API mode)* | `evals/datasets/cases.json` |
| **Voice Workout Parsing** (`/v1/workout/voice/parse`) | `npm run eval:llm` | `evals/datasets/cases.json` |
| **Plan Meal Recipe** (`/v1/plans/meal/recipe`) | `npm run eval:llm` | `evals/datasets/cases.json` |
| **Recipe URL Import & Prompt Injection** (`/v1/recipes/import-url`) | `npm run eval:llm` | `evals/datasets/cases.json` |

---

## 2. How to Run

### A. Live Meal Photo Eval (Existing Weighed-Plate Harness)
```bash
npm run eval:photos
# Optional overrides:
npm --prefix server run eval:photos -- --model gemini-3.5-flash-lite --only dal-chawal-01
```
Baseline results live in `server/scripts/eval-photos/results/`.

### B. Direct Live Gemini Eval (`--mode gemini`, default)
Reads `GEMINI_API_KEY` from your environment or `server/.env` (never prints or commits the key):
```bash
npm run eval:llm
# Filter to one category:
npm run eval:llm -- --category coach_ask
# Override model:
npm run eval:llm -- --model gemini-3.5-flash-lite
# Save timestamped report to evals/results/:
npm run eval:llm -- --save
```

### C. Full Server End-to-End Eval (`--mode api`)
Exercises Ripe's **real** deterministic-first routing, Zod validation, prompt templates, response parsers, and live Gemini through the running server (`npm --prefix server run dev`):
```bash
EVAL_API_URL=http://localhost:8000 EVAL_BEARER_TOKEN=<token> npm run eval:llm -- --mode api --save
```

### D. Delegate Photo Eval
```bash
npm run eval:llm -- --photos
```

---

## 3. When to Run Evals
- Whenever changing `server/src/ai/prompts.ts`, `menuScan.ts`, `schemas.ts`, `coachTemplates.ts`, `model.ts`, or `GEMINI_API_KEY` model defaults.
- Before merging changes that touch untrusted input handling (`import-url`, `analyze/correct`, `analyze/text`, `coach/ask`).
- When `meal_corrections` or PostHog signals a rising user edit rate.

See [`rubric.md`](./rubric.md) for pass/fail scoring criteria.

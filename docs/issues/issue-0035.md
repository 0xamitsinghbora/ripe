# ISSUE-0035: `india-recipes.json` missing (0 prebuilt recipes) & background enrichment burns AI quota

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0035` |
| **Status** | `in_progress` (quota bug fixed; `india-recipes.json` requires `GEMINI_API_KEY` prebuild) |
| **Priority** | **P0** |
| **Persona** | Both (most severe for India/Tier-3 free users and Tier-1 3-scan users) |
| **Area** | `server/src/plans/recipes/recipeLibrary.ts`, `lib/db/repositories/mealPlanRepository.ts`, `server/src/app.ts` |
| **Days** | Days 1–14 (1 AI call/day), Day 15+ (0 AI calls/day on India free tier) |
| **Found** | 2026-12-21 (Live server log + `GET /v1/recipes/prebuilt/dal-tadka` → `404` + codebase audit) |

## Summary

`server/data/recipes/india-recipes.json` is absent (`0 prebuilt recipes`), so opening any uncached meal-plan recipe invokes the AI model and consumes quota. Separately, tapping "I ate this" triggers `enrichPlanMealWithFdc` → `api.analyzeText` with `allowModel: true`, silently burning quota.

## Steps to Reproduce

1. Boot server: logs `0 prebuilt recipes`.
2. Call `GET /v1/recipes/prebuilt/dal-tadka` → `404 {"error":{"code":"not_found","message":"No prebuilt recipe for that key"}}`.
3. With `EVERYONE_PRO=false`, log a planned meal or open its recipe on the free tier.

## Actual Behavior

- `server/src/plans/recipes/recipeLibrary.ts:22` expects `india-recipes.json` (not present on disk).
- `lib/db/repositories/mealPlanRepository.ts:30-56` fires `api.analyzeText` in the background per unmeasured food when logging a planned meal, hitting `beforeAiCall(c)`.

## Expected Behavior

Ship/prebuild `india-recipes.json`, and pass `allowModel: false` (or deterministic FDC/INDB lookup only) for background `enrichPlanMealWithFdc` so logging a planned meal never consumes user AI quota.

## User Impact

Free-tier users silently burn their scarce AI quota just by viewing recipes or logging planned meals, hitting `403` paywalls by Day 15+ when `EVERYONE_PRO=false`.

---
Back to [TRACKER.md](./TRACKER.md)

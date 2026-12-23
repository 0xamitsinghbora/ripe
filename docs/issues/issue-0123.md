# ISSUE-0123: Client misreports HTTP `429 rate_limited` as `"You're offline"`

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0123` |
| **Status** | `open` |
| **Priority** | **P2** |
| **Persona** | Users hitting rate limits during meal plan generation |
| **Area** | `lib/mealPlan/planSource.ts` |
| **Found** | 2026-12-23 (Real Android 16 emulator + Docker `ripe-api` E2E run) |

## Summary

When `POST /v1/plans/meal` returns HTTP `429 rate_limited`, `withDeviceFallback()` inside `mealPlanFor()` (`lib/mealPlan/planSource.ts:21-31, 85-90`) catches it and falls back to `basicOfflineMealPlan()`, which throws `"You're offline. Reconnect to generate a meal plan matching your diet and allergies."`.

## Actual Behavior

- Server logged `--> POST /v1/plans/meal 429 4ms`.
- Client displayed `"Seed failed: You're offline. Reconnect to generate a meal plan matching your diet and allergies."`.

## Expected Behavior

- Only network failures, timeouts, and `5xx` errors trigger offline fallback. HTTP `429` surfaces a clear rate-limit message.

## Suggested Fix

Update `withDeviceFallback()` / `mealPlanFor()` to rethrow `4xx` API errors (`429`, `400`) instead of treating them as offline.

## Impact

Misleading error messages causing users to debug their connection when they are actually rate-limited (compounded by `ISSUE-0108`).

---
Back to [TRACKER.md](./TRACKER.md)
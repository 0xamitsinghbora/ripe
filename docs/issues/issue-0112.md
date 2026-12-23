# ISSUE-0112: `EVERYONE_PRO=true` default and unset `AI_DAILY_GLOBAL_LIMIT` leave AI spend uncapped

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0112` |
| **Status** | `open` |
| **Priority** | **P1** |
| **Persona** | Production operators / all AI users |
| **Area** | `server/src/env.ts`, `server/src/services/entitlements.ts`, `shared/pricing/catalog.ts` |
| **Found** | 2026-12-23 (Config & architecture audit) |

## Summary

`EVERYONE_PRO` defaults to `true` (`server/src/env.ts:99`), granting every signed-in user the paid daily AI quota (`10 AI calls/day`, `shared/pricing/catalog.ts:45-50`). Combined with `AI_DAILY_GLOBAL_LIMIT` being optional/unset by default (`server/src/env.ts:69`), there is no automatic global spend ceiling unless operators explicitly configure it.

## Actual Behavior

- Until `EVERYONE_PRO=false` is set, every account (including free sign-ups) can consume up to `10` Gemini calls/day (photo analysis, coach, recipe generation, menu scan, voice workout fallback).
- If `AI_DAILY_GLOBAL_LIMIT` is unset, `checkGlobalDailyAiBudget` (`server/src/services/entitlements.ts:520-536`) is a no-op.
- With 10,000 DAU averaging just 3 AI calls/day (`30,000` calls/day, bursty around meal times), capacity and reliability are dictated entirely by the Gemini API tier's RPM/TPM/RPD limits — well before Node CPU saturates.

## Expected Behavior

- Launch configuration must explicitly set `AI_DAILY_GLOBAL_LIMIT` as a cost circuit breaker and set `EVERYONE_PRO=false` once billing is enabled.
- Consider startup warnings in `NODE_ENV=production` when `AI_DAILY_GLOBAL_LIMIT` is unset or `EVERYONE_PRO=true` is left enabled unintentionally.

## Suggested Fix

1. Add `AI_DAILY_GLOBAL_LIMIT` to `.env.example` and production deployment config with a conservative daily ceiling.
2. Emit a `[ai:config]` warning in `NODE_ENV=production` if `AI_DAILY_GLOBAL_LIMIT` is unset or `EVERYONE_PRO=true`.
3. Set `EVERYONE_PRO=false` as part of the paid-launch checklist.

## Impact

Risk of unexpected Gemini billing spikes or widespread `503 ai_unavailable` responses when Gemini RPM/RPD quotas are exhausted during traffic surges.

---
Back to [TRACKER.md](./TRACKER.md)

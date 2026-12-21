# ISSUE-0048: India free AI quota resets at UTC midnight (5:30 AM IST) instead of local day

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0048` |
| **Status** | `open` |
| **Priority** | **P1** |
| **Persona** | Both (India / Tier-3 users, early risers & Ramzan Sehri loggers) |
| **Area** | `server/src/services/entitlements.ts`, `lib/pricing/entitlementLogic.ts` |
| **Days** | Days 1–14 (every daily reset boundary) |
| **Found** | 2026-12-21 (21-day E2E audit on HEAD `b8c1b78`) |

## Summary

`utcDayKey(now) = now.toISOString().slice(0, 10)` resets the 1/day India free AI quota at UTC midnight (`05:30 IST`), ignoring user timezone and waking-day rollover.

## Steps to Reproduce

1. Log a meal at `04:30 IST` (e.g., Sehri) or `00:30 IST` after using the previous day's free scan.

## Actual Behavior

Both timestamps map to the previous UTC date (`entitlements.ts:34-36, 405-419`; `entitlementLogic.ts:30-32, 92`).

## Expected Behavior

Key daily free quota by the user's local calendar date (or waking-day rollover).

## User Impact

Late-night snacks past midnight IST and pre-dawn Sehri meals wrongly hit "daily limit reached".

---
Back to [TRACKER.md](./TRACKER.md)

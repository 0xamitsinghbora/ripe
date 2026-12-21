# ISSUE-0050: `trialReminder` hardcodes `"Your free week ends in 2 days"` on 14-day trials

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0050` |
| **Status** | `open` |
| **Priority** | **P1** |
| **Persona** | Both (all Tier-1 markets) |
| **Area** | `lib/notifications/planner.ts`, `shared/pricing/catalog.ts` |
| **Days** | Day 12 |
| **Found** | 2026-12-21 (21-day E2E audit on HEAD `b8c1b78`) |

## Summary

`trialReminder` hardcodes `title: "Your free week ends in 2 days"` even though all Tier-1 markets in `shared/pricing/catalog.ts:154-404` offer `trialDays: 14`.

## Steps to Reproduce

1. Start a 14-day Tier-1 trial and inspect scheduled reminder on Day 12.

## Actual Behavior

`planner.ts:696-705` emits `"Your free week ends in 2 days"`.

## Expected Behavior

Interpolate the actual trial duration (`"Your 2-week free trial ends in 2 days"` or `${trialDays}-day free trial`).

## User Impact

Confusing/inaccurate renewal warning that undermines trust around billing.

---
Back to [TRACKER.md](./TRACKER.md)

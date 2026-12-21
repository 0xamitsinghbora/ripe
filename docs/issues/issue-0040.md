# ISSUE-0040: Cached entitlement expiry leaves `quota` reporting Paid limits (10/day)

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0040` |
| **Status** | `open` |
| **Priority** | **P0** |
| **Persona** | Both (users whose trial/prepaid pass expires) |
| **Area** | `lib/pricing/entitlementLogic.ts` |
| **Days** | Day 15 (immediately after 14-day Tier-1 trial expiry) |
| **Found** | 2026-12-21 (21-day E2E audit on HEAD `b8c1b78`) |

## Summary

When a cached paid entitlement expires locally, `computeEffectiveEntitlement` sets `isPaid: false` and `status: "expired"` but returns the stale `cached.quota` (still reporting `tier: "paid"`, `limit: 10`).

## Steps to Reproduce

1. Cache a paid entitlement whose `expiresAt <= nowMs`.
2. Call `computeEffectiveEntitlement()`.

## Actual Behavior

In `lib/pricing/entitlementLogic.ts:124-139`:
```ts
return {
  isPaid, ...,
  status: isPaid ? cached.entitlement.status : expired ? "expired" : "free",
  quota: cached.quota, // stale paid quota
};
```

## Expected Behavior

Reset/recompute `quota` to free-tier limits when `expired === true` instead of returning `cached.quota`.

## User Impact

UI displays remaining paid scans (e.g., 10/day) after expiry while the server rejects requests.

---
Back to [TRACKER.md](./TRACKER.md)

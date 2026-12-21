# ISSUE-0060: Hydration target applies `+15%` globally with no cap/floor & ignores rollover

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0060` |
| **Status** | `open` |
| **Priority** | **P2** |
| **Persona** | Both (non-India users, heavy users, small women, breastfeeding mothers, shift workers) |
| **Area** | `lib/nutrition/hydration.ts`, `lib/nutrition/useDayWater.ts` |
| **Days** | Days 1–21 |
| **Found** | 2026-12-21 (21-day E2E audit on HEAD `b8c1b78`) |

## Summary

`getHydrationTarget` unconditionally applies India's `+15%` tropical multiplier, ignores `sex` and `maternity` whenever `weightKg > 0`, and has no safe upper cap (`120 kg → 4,850 ml`) or lower floor (`42 kg F → 1,700 ml`). `useDayWater.ts:18` keys logs by calendar midnight instead of `dayOf(date, rollover)`.

## Expected Behavior

Gate `+15%` on climate/region, apply reasonable min/max caps and maternity adjustments, and key water logs by waking-day rollover.

## User Impact

Inflated water goals outside India, extreme targets at weight tails, and split water totals for shift workers.

---
Back to [TRACKER.md](./TRACKER.md)

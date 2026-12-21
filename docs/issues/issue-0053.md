# ISSUE-0053: `liftTrendNote` ignores rep progression on weighted lifts

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0053` |
| **Status** | `open` |
| **Priority** | **P1** |
| **Persona** | Both |
| **Area** | `lib/workout/liftProgress.ts` |
| **Days** | Days 8–21 (once `>= 3` points span `>= 1` week) |
| **Found** | 2026-12-21 (21-day E2E audit on HEAD `b8c1b78`) |

## Summary

For weighted lifts, `liftTrendNote` compares only `weight` and ignores `reps`, telling double-progression lifters they are "Holding steady" even when adding 4 reps per set.

## Actual Behavior

`liftProgress.ts:47, 50, 62-74`: `kind` is `"weight"` whenever any point has `weight > 0`, and `change = liftValue(kind, last) - liftValue(kind, first)` subtracts `weight` only.
- `10 kg × 8` → `10 kg × 10` → `10 kg × 12` outputs **`"Holding steady for 3 weeks. Try one more rep next time."`**
- `40 kg × 8` → `30 kg × 12` reads **`"A dip is normal"`**.

## Expected Behavior

Evaluate estimated 1RM or `(weight, reps)` together when generating lift trend copy.

## User Impact

Discouraging and inaccurate feedback for users following the app's own double-progression rep scheme.

---
Back to [TRACKER.md](./TRACKER.md)

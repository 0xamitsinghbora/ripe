# ISSUE-0008: Active workout does not clarify per-dumbbell vs total weight

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0008` |
| **Status** | `open` |
| **Priority** | **P1** |
| **Persona** | Male (all beginners) |
| **Area** | Active Workout Session (`Dumbbell Bench Press`) |
| **Found** | 2026-12-21 (Release APK v1.2.1 on Android 13 `irobpz7tjj4dtkw4`, `1080×2400`) |

## Summary

Bilateral dumbbell exercises show `0 kg` without specifying whether the user should log one dumbbell or both combined.

## Steps to Reproduce

1. Build a workout plan (`Full gym`, `Beginner`) and start `Upper A`.
2. Look at Set 1 of `Dumbbell Bench Press`.

## Actual Behavior

- Weight input displays **`0 kg`** with no unit hint (`per hand` / `each` / `total`).

## Expected Behavior

- Show a subtle hint (e.g., `kg each` / `per hand` or `total`) for dumbbell/kettlebell exercises so beginners log consistently.

## User Impact

Beginners frequently log half or double the weight, throwing off progression tracking.

---
Back to [TRACKER.md](./TRACKER.md)

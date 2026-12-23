# ISSUE-0126: Unbounded per-day MMKV keys + repeated `getAllKeys()` scans

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0126` |
| **Status** | `open` |
| **Priority** | **P2** |
| **Persona** | Long-term daily trackers (Day 365 → Day 1,000+) |
| **Area** | `lib/db/repositories/planLogRepository.ts`, `lib/nutrition/hydration.ts`, `lib/sync/syncPayload.ts` |
| **Found** | 2026-12-23 (Day-1,000 scaling analysis & code audit) |

## Summary

Daily `hydration_log_YYYY-MM-DD` and `plan_log_YYYY-MM-DD` keys grow linearly by **+730 MMKV keys/year** (**2,006 keys by Day 1,000**). `storage.getAllKeys()` is scanned linearly across multiple sites:
- `lib/db/repositories/planLogRepository.ts:63, 73`
- `lib/nutrition/hydration.ts:218`
- `lib/sync/syncPayload.ts:82, 139`

## Actual Behavior

`buildSyncPayload()` and `buildDeltaSyncPayload()` call `getAllKeys()` twice and parse every daily key 5 seconds after every edit.

## Expected Behavior

- Bounded MMKV key count scaling with months (or SQLite tables), not days.

## Suggested Fix

Group daily hydration and plan logs into monthly buckets (`hydration_YYYY-MM`, `plan_log_YYYY-MM`) or SQLite tables, reducing 2,006 keys at Day 1,000 to ~33 keys.

## Impact

Linearly degrading MMKV enumeration and sync-check latency over time.

---
Back to [TRACKER.md](./TRACKER.md)
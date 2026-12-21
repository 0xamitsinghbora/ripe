# ISSUE-0041: Cloud sync omits key user data & account switch leaks local state

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0041` |
| **Status** | `open` |
| **Priority** | **P0** |
| **Persona** | Both (female users critically impacted by lost `cycle_log`) |
| **Area** | `lib/sync/syncPayload.ts` |
| **Days** | Any reinstall, phone switch, or shared-device account switch (Days 1–21+) |
| **Found** | 2026-12-21 (21-day E2E audit on HEAD `b8c1b78`) |

## Summary

`cycle_log`, `food_memory`, `hydration_log_*`, and `plan_log_*` are never cloud-synced (lost on reinstall). Meanwhile `day_targets`, `skipped_days`, `moments_seen`, `milestones_shown`, and `meal_prep_ticks` are omitted from both `SYNCED_STORAGE_KEYS` and `USER_LOCAL_ONLY_KEYS`, leaking across account switches on one device.

## Steps to Reproduce

1. Log period history, water, or vessel preferences; reinstall/restore on a new phone → data is gone.
2. Pause a plan / skip days on Account A, switch to Account B on the same phone → Account B inherits Account A's `day_targets`, `skipped_days`, and shown milestones.

## Actual Behavior

In `lib/sync/syncPayload.ts:12-44, 65-82`, those 5 keys are never cleared by `clearSyncedUserData`.

## Expected Behavior

Sync `cycle_log` (with opt-in/privacy consideration), `food_memory`, `hydration_log_*`, and `plan_log_*`, and clear every per-user key on sign-out / account switch.

## User Impact

Silent permanent loss of period history, water logs, and learned vessels on reinstall, plus cross-account state contamination on shared phones.

---
Back to [TRACKER.md](./TRACKER.md)

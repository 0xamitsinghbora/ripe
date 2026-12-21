# ISSUE-0014: Cycle screen UX & PCOS awareness gaps

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0014` |
| **Status** | `open` |
| **Priority** | **P1** |
| **Persona** | Female |
| **Area** | `app/app/(settings)/cycle.tsx`, `components/cycle/LogPeriodSheet.tsx` |
| **Found** | 2026-12-21 (Release APK v1.2.1 on Android 13 `irobpz7tjj4dtkw4`, `1080×2400`) |

## Summary

`Lighter workouts on period days` looks like a row missing its switch, PCOS users still see `of about 28`, and `Log period` only reaches 7 days back.

## Steps to Reproduce

1. On a female profile with `PCOS or PCOD`, log `Period · Day 1` from Today.
2. Open `You` → `Cycle` and inspect the settings card, status card, and `Log period` sheet.

## Actual Behavior

- **`Lighter workouts on period days`** sits inside the same card directly between two switches (`Track my periods`, `Hide weight jumps`), with **no toggle switch and no chevron** — it cannot be turned off and looks incomplete.
- Status card reads **`Day 1 of about 28`** with no caveat for **PCOS** (where cycles are often longer or irregular).
- `Log period` sheet only offers start dates up to **7 days back** (`Today` through `Tue 15`), so a first-time user cannot log a previous period from 2–3 weeks ago.

## Expected Behavior

- Add a toggle switch for lighter workouts on period days (or separate it clearly as an informational row).
- Add a gentle caveat when PCOS is selected about cycle lengths varying beyond ~28 days.
- Allow picking an earlier date in `Log period` so new users can enter their most recent cycle.

## User Impact

Reduces clarity and control in a core female health feature.

---
Back to [TRACKER.md](./TRACKER.md)

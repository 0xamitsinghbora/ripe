# ISSUE-0121: Unvirtualized `WorkoutHistoryScreen` + O(N² log N) `workoutHighlight()` per row

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0121` |
| **Status** | `open` |
| **Priority** | **P1** |
| **Persona** | Consistent lifters (200–1,000+ logged sessions) |
| **Area** | `app/app/(workout)/history.tsx`, `components/workout/train/SessionRow.tsx`, `lib/workout/workoutHighlight.ts` |
| **Found** | 2026-12-23 (Day-1,000 client benchmark & RN audit) |

## Summary

`WorkoutHistoryScreen` (`app/app/(workout)/history.tsx:46-51`) renders every week and every `<SessionRow>` synchronously inside a `ScrollView` using `.map()` (zero virtualization). Each row calls `workoutHighlight(session, history, unit)` (`lib/workout/workoutHighlight.ts:62-66`), which filters, sorts, and linearly scans all earlier sessions/exercises/sets.

## Actual Behavior

Worst-case plateau lifter (6 exercises × 4 sets = 24 sets/session, flat weights so no early exit):
- 50 sessions (1,200 sets): `2.3 ms`
- 200 sessions (4,800 sets): `7.1 ms`
- 500 sessions (12,000 sets): `14.1 ms`
- **1,000 sessions (24,000 sets): `38.3 ms` in V8** (~200–350 ms in Hermes) — before counting native view creation for 1,000+ rows and ~150 headers.

## Expected Behavior

- Smooth virtualized scrolling with O(1) per-row highlight lookup.

## Suggested Fix

1. Replace `ScrollView + .map()` with `FlatList` / `SectionList` (`initialNumToRender={12}`, `windowSize={5}`, `removeClippedSubviews`).
2. Compute and persist each session's highlight once when the workout completes, or precompute in a single O(N) pass.

## Impact

Long screen-open stalls and heavy native view memory usage for long-term strength users.

---
Back to [TRACKER.md](./TRACKER.md)
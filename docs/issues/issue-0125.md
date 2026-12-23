# ISSUE-0125: `Math.min/max(...arr)` spread hazards on growing arrays

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0125` |
| **Status** | `open` |
| **Priority** | **P2** |
| **Persona** | Long-term daily trackers (multi-year histories) |
| **Area** | `lib/nutrition/useCheckIn.ts`, `lib/ui/chartLayout.ts`, `lib/ui/chartSummary.ts`, `components/ui/Sparkline.tsx` |
| **Found** | 2026-12-23 (Client RN/Day-1,000 audit) |

## Summary

Multiple hot render paths spread unbounded arrays directly into `Math.min(...)` / `Math.max(...)`:
- `lib/nutrition/useCheckIn.ts:37` (`Math.max(...meals.map((m) => m.updatedAt))`)
- `lib/ui/chartLayout.ts:56-57` (`Math.min(...values, ...measured, ...)`, `Math.max(...)`)
- `lib/ui/chartSummary.ts:25` (`Math.min(...values)`, `Math.max(...values)`)
- `components/ui/Sparkline.tsx:27-28` (`Math.min(...pts.map((p) => p.v))`, `Math.max(...)`)

## Actual Behavior

Allocates temporary arrays and pushes every element onto the JS call stack on render. Under Hermes (smaller call-stack argument limit than V8), sufficiently large histories can throw `RangeError: Maximum call stack size exceeded`.

## Expected Behavior

- O(N) loop with O(1) extra memory and no call-stack limit.

## Suggested Fix

Replace unbounded `Math.min/max(...arr)` spreads with a simple `for` loop helper.

## Impact

Unnecessary GC pressure on every render and crash risk on very large user histories.

---
Back to [TRACKER.md](./TRACKER.md)
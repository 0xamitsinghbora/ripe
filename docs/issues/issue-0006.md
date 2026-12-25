# ISSUE-0006 — CycleCalendar Fertile legend dot mismatch and faint out-of-month period numbers

- **Status:** `open`
- **Severity:** `Low`
- **Persona & Day:** `Female User – Day 1 & Day 21`

## Steps to Reproduce
1. Complete onboarding as Female, enable `Cycle -> Track my periods`.
2. Log a period on `26 Dec 2026`.
3. Inspect the `Cycle` calendar for December 2026 and January 2027 (Day 21, dark mode).

## Expected vs. Actual Behavior
- **Expected:**
  - The `Fertile` legend dot matches the actual fertile calendar day styling (borderless filled tint).
  - Out-of-month period dates (`28`, `29`, `30` of Dec shown in Jan 2027) remain comfortably legible in dark mode.
- **Actual:**
  - The `Fertile` legend dot renders a bordered blue ring (`border={fertile.data}`), whereas fertile calendar cells (`4–8, 10`) have **no border** (`bg: fertile.tint, text: fertile.ink`).
  - Out-of-month cells apply `opacity: 0.35` to the entire cell container (shrinking text contrast over dark-rose period circles).

## Evidence
- Screenshots: `docs/testing/e2e-artifacts/qa-run/f-d01-15-cycle-logged.png` and `docs/testing/e2e-artifacts/qa-run/f-d21-cycle.png`.
- `components/cycle/CycleCalendar.tsx` line 150: `<LegendDot color={fertile.tint} border={fertile.data} label="Fertile" />` vs lines 69–70: `case "fertile": return { bg: fertile.tint, text: fertile.ink };`.
- `components/cycle/CycleCalendar.tsx` line 127: `opacity: day.inMonth ? 1 : 0.35`.

## Suspected Root Cause
Legend props and cell style diverged for `"fertile"`, and uniform `opacity: 0.35` dims both the filled pill and its text in dark mode.

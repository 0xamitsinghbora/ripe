# ISSUE-0141 — Today quick-log pill reads "Period · Day 15" during non-period phases

- **Severity:** Low
- **Persona & Day:** Female User – Day 15 (`2027-01-06`, Ovulation window)
- **Branch:** `fix/issue-0141`

## Steps to Reproduce
1. Enable period tracking and log a period starting Dec 23.
2. Advance date to Jan 6, 2027 (Cycle Day 15, Ovulation window).
3. Look at the quick-log chip row on the `Today` tab.

## Expected vs. Actual Behavior
- **Expected:** During days 1–5 (`phase.day <= PERIOD_DAYS`), label says `"Period · Day X"`. After bleeding ends (follicular/ovulation/luteal), label says `"Cycle · Day X"`.
- **Actual:** Chip reads `"Period · Day 15"`, implying a 15-day period.

## Evidence
- UI dump on Day 15: `desc='Period · Day 15' | text='Period · Day 15'`
- `components/home/HomeQuickLog.tsx:35`: `const periodLabel = phase ? \`Period · Day ${phase.day}\` : "Log period";`

## Suspected Root Cause
`HomeQuickLog.tsx` hardcodes the `"Period · Day"` prefix for all cycle days instead of switching to `"Cycle · Day"` once `phase.day > PERIOD_DAYS`.

# ISSUE-0135 — Luteal phase macro split (`+15 g carbs · +4 g fat`) ignored on Today tab

- **Severity:** High
- **Persona & Day:** Female User – Day 21 (`2027-01-12`, Luteal phase)
- **Branch:** `fix/issue-0135`

## Steps to Reproduce
1. Complete onboarding as a Female user (PCOS, `1,532 kcal` target, Day 1 = Dec 23).
2. Enable `Track my periods` and log a period starting Dec 23.
3. Advance device date 20 days to Jan 12, 2027 (Cycle Day 21, Luteal phase).
4. Compare daily macro targets on `Cycle` settings screen vs `Today` tab.

## Expected vs. Actual Behavior
- **Expected:** `Cycle` states `Today: +100 kcal · +15 g carbs · +4 g fat · +250 ml water`. On `Today`, carbs should be `184 + 15 = 199 g` and fat `48 + 4 = 52 g` (or aligned with the exact calorie delta).
- **Actual:** `Today` displays `1,632 kcal` (`+100`), `Protein: 91 g`, `Carbs: 209 g` (**+25 g**, all 100 kcal dumped into carbs), and `Fat: 48 g` (**+0 g**).

## Evidence
- `b_d21_cycle.png`: `Today: +100 kcal · +15 g carbs · +4 g fat · +250 ml water`
- `b_d21_today.png`: `1,632 kcal left of 1,632 · 100 extra · Luteal phase`, `Protein 0/91 g`, `Carbs 0/209 g`, `Fat 0/48 g`

## Suspected Root Cause
`useDayCalorieTarget.ts` adds `cycleAdj.kcalDelta` (`+100`), and the Today macro derivation adds the entire calorie delta to carbs without applying `cycleAdj.carbsDeltaG` and `cycleAdj.fatDeltaG`.

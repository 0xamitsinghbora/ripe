# ISSUE-0140 — Skin Sense shows "maternity cautions" subtitle to male users

- **Severity:** Low
- **Persona & Day:** Male User – Day 1 (`2026-12-23`)
- **Branch:** `fix/issue-0140`

## Steps to Reproduce
1. Complete onboarding as a Male user with skin concerns.
2. Open `You` → `Skin Sense`.
3. Read the subtitle under `Check an ingredient list`.

## Expected vs. Actual Behavior
- **Expected:** Male users see `"Flag fragrance, irritants & routine overlaps offline"` (or omit `"maternity cautions"` when `sex === "male"`).
- **Actual:** Subtitle reads `"Flag fragrance, maternity cautions & overlaps offline"`.

## Evidence
- Screenshot `a_d01_skinsense.png`
- `app/app/(skin)/index.tsx:163`

## Suspected Root Cause
Hardcoded subtitle string in `app/app/(skin)/index.tsx` does not adapt to `profile.data.sex`.

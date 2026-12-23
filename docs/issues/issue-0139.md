# ISSUE-0139 — Sensitive skin routine still shows "Pause the newest active" card

- **Severity:** Medium
- **Persona & Day:** Female User – Day 1 (`Breakouts · Sensitive skin`)
- **Branch:** `fix/issue-0139`

## Steps to Reproduce
1. Complete onboarding with skin concerns `Breakouts` + `Sensitive skin`.
2. Open `You` → `Skin Sense`.
3. Confirm the generated routine has zero actives (only fragrance-free cleanser, moisturiser, and SPF).
4. Scroll to the bottom card.

## Expected vs. Actual Behavior
- **Expected:** When a routine contains no active ingredients (`cadence`/active step absent), hide the `"Pause the newest active"` reaction card or adapt the copy to say `"Already on gentle care"`.
- **Actual:** Card reads `"Skin felt irritated? Pause the newest active and switch to gentle care"`, even though no active exists in the routine.

## Evidence
- UI dump `b_d01_skin.png`: only cleanser, moisturiser, and sunscreen are present, yet `SkinRoutineCard.tsx:171` renders `subtitle="Pause the newest active and switch to gentle care"`.

## Suspected Root Cause
`SkinRoutineCard.tsx` always renders the `"Skin felt irritated?"` row with hardcoded active-pausing copy whenever `onReportReaction` is passed, without checking whether the routine actually has any active step (`hasActive`).

# ISSUE-0007 — Rapid water quick-adds stack duplicate toasts that cover cards and block scrolling

- **Status:** `open`
- **Severity:** `Low`
- **Persona & Day:** `Male User – Day 1`

## Steps to Reproduce
1. Complete onboarding and log one meal so the `Water` card is visible on `Today`.
2. Tap `+` (`Add 250 ml of water`) twice quickly.
3. Immediately attempt to scroll down the `Today` screen over the middle of the screen.

## Expected vs. Actual Behavior
- **Expected:** Rapid water taps update or replace a single water confirmation toast (keeping the Undo button and showing the latest logged amount or cumulative message) instead of stacking identical pills vertically over the Water/Weight/Body cards.
- **Actual:** Two identical `"Logged 250 ml water | Undo"` toasts stack vertically, covering the Water, Weight, and Body/Waist/Progress buttons and intercepting the swipe gesture (`m-d01-18-today-scrolled.png`).

## Evidence
- Screenshot: `docs/testing/e2e-artifacts/qa-run/m-d01-18-today-scrolled.png`.
- UI dump (`task-206`): two simultaneous `View d='Logged 250 ml water'` nodes at `[88,740-632,836]` and `[88,852-632,948]`, swallowing the swipe from `(360,850)` to `(360,250)`.

## Suspected Root Cause
`components/ui/Toast.tsx` always appends new toasts (`setToasts((current) => [...current, toast])`) without supporting a dedupe/replacement `key` (or capping concurrent identical toasts), and `components/home/HomeWaterAdd.tsx` calls `Toast.show(...)` on every `+` tap.

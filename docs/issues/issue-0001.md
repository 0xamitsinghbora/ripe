# ISSUE-0001: Poha logs 767 kcal / 35 g fat for 250 g (local Indian Food DB)

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0001` |
| **Status** | `open` |
| **Priority** | **P0** |
| **Persona** | Both (found on Male) |
| **Area** | Indian Food DB / Text Analysis (`POST /v1/analyze/text`) |
| **Found** | 2026-12-21 (Release APK v1.2.1 on Android 13 `irobpz7tjj4dtkw4`, `1080×2400`) |

## Summary

Typing `2 boiled eggs and 1 bowl poha` returns 922 kcal total because Poha (250 g) is stored as 767 kcal and 35 g fat.

## Steps to Reproduce

1. Complete onboarding on a fresh install (Male test profile).
2. On Today, type `2 boiled eggs and 1 bowl poha` in the capture bar and tap Send.
3. Open the logged meal `Boiled Eggs with Poha`, then tap `Poha`.

## Actual Behavior

- `POST /v1/analyze/text` returned HTTP `200` in `38ms` (deterministic local DB match, no LLM call).
- `Boiled Eggs, 2 pcs`: `155 kcal` (accurate).
- `Poha, 250 g`: **`767 kcal` (`15 g` protein, `97 g` carbs, `35 g` fat)** — `~307 kcal/100 g`, citing IFCT 2017 / INDB.
- By contrast, the app's own generated meal plan listed `Poha, Paneer Bhurji & Guava` at **`342 kcal`**.
- For comparison, Female typing `2 idli and 1 bowl sambar` matched in `7ms` at **`345 kcal` (`11 g P`, `50 g C`, `11 g F`)**.

## Expected Behavior

- Cooked breakfast poha should be roughly `110–135 kcal/100 g` (`~280–340 kcal` and `~6–9 g` fat for `250 g`).
- Check whether the text matcher picked a dry flattened-rice, fried chivda/namkeen entry, or a corrupted INDB recipe for `poha`, and add sanity-bound checks for cooked staple dishes.

## User Impact

Severe trust loss for Indian users logging one of the most common breakfast foods. Because the match is deterministic in local DB (`38ms`), every user logging poha hits this error.

---
Back to [TRACKER.md](./TRACKER.md)

# ISSUE-0020: Christmas banner swallows the entire Food tab above the fold

| Field | Value |
| --- | --- |
| **ID** | `ISSUE-0020` |
| **Status** | `open` |
| **Priority** | **P2** |
| **Persona** | Both |
| **Area** | Festival card on `app/(tabs)/diet` |
| **Found** | 2026-12-21 (Release APK v1.2.1 on Android 13 `irobpz7tjj4dtkw4`, `1080×2400`) |

## Summary

On Dec 21, the Christmas card, chart, and Quick add chips fill the entire Food tab — pushing both `Make my plan` and a newly generated meal plan off-screen — and use past-tense copy before confirmation.

## Steps to Reproduce

1. Open the `Food` tab on Dec 21 (before and immediately after generating a meal plan).

## Actual Behavior

- The entire initial viewport shows `CHRISTMAS IS ON FRIDAY`, `This week, per day`, and `Quick add` (`Plum cake`, `Kulkul`, `Rose cookie`, `Marzipan`).
- Even right after tapping `Make my plan`, the user lands back on Food and sees only Christmas with just the week date strip peeking at the bottom.
- Headline says past-tense **`"We've made room for it"`** before the user taps `Sounds good`, while Today's calorie target has not yet adjusted.
- Bar chart shows a number (`2,481`) only above Friday; M/T/W/T/S/S have no values.
- `Quick add` chips omit units (`"Rose cookie 75 each"`, `"Marzipan 68 each"` instead of `kcal`).

## Expected Behavior

- Keep the meal plan / `Make my plan` CTA visible above the fold (use a compact dismissible banner or place the chart/quick-add lower).
- Use proposed/future phrasing until confirmed, label all chart bars or deltas, and include `kcal` on quick-add chips.

## User Impact

Disorients first-time users who just want to create or view their meal plan during festival weeks.

---
Back to [TRACKER.md](./TRACKER.md)

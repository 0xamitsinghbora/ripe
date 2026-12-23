# ISSUE-0136 — `TapeSheet` clips "HOW TO MEASURE" guide on compact 720p screens

- **Severity:** Medium
- **Persona & Day:** Male User – Day 1 (720×1280 emulator)
- **Branch:** `fix/issue-0136`

## Steps to Reproduce
1. On a 720×1280 Android device/emulator, navigate to `You` → `Waist` (`Add measurements`).
2. Observe the `HOW TO MEASURE` card right above the `Save` button.

## Expected vs. Actual Behavior
- **Expected:** Neck, Waist, and Hips measurement instructions are fully readable (or smoothly scrollable).
- **Actual:** `"Directly over the navel (more accurate"` / `"than jeans size)"` is sliced in half horizontally at the bottom edge of the container, and the entire `"Hips"` instruction row is hidden off-screen.

## Evidence
- Screenshot `a_d01_tape.png`
- UI XML bounds: `text='Directly over the navel (more accurate than jeans size)' | bounds=[172,1010][660,1072]`, `text='Hips' | bounds=[60,1090][156,1072]`, `desc='Save' | bounds=[36,1096][684,1200]`

## Suspected Root Cause
`TapeForm` inside `components/body/TapeSheet.tsx` renders tall wheels + the full `HOW TO MEASURE` card inside `ModalSheet` without compact spacing or scrolling, causing vertical clipping on 720×1280 viewports.

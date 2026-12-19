# Ripe redesign: build roadmap

This folder turns the mockups in `docs/ui/` into small, ordered build tasks. Each task is one screen or one shared piece, with exact files, data sources, layout, copy, states and a "done when" checklist.

It is written to be handed to a coding model one task at a time. Give the model this README, the phase file, and the one task. Do not give it the whole roadmap at once.

## Files

| File | What it covers | Tasks |
| --- | --- | --- |
| [00-foundation.md](00-foundation.md) | Colours, font, type scale, spacing, shared components, the body characters | F-01 to F-14 |
| [01-navigation.md](01-navigation.md) | Four tabs, the capture bar, removing the Add tab and coach button | N-01 to N-05 |
| [02-onboarding.md](02-onboarding.md) | Every onboarding step, plan reveal, reminders, saving the plan | OB-00 to OB-19 |
| [03-today.md](03-today.md) | Today and every screen inside it: logging, meals, nutrients, coach, report, progress | TD-01 to TD-21 |
| [04-food.md](04-food.md) | Food tab and meal plans | FD-01 to FD-15 |
| [05-train.md](05-train.md) | Train tab and workouts | TR-01 to TR-15 |
| [06-you.md](06-you.md) | You tab and settings | YU-01 to YU-14 |
| [07-details.md](07-details.md) | The 15 deeper moments: plateau, milestone, pause, widgets and more | DT-01 to DT-15 |
| [08-new-features.md](08-new-features.md) | Family, the cook's list, progress photos (no mockup yet) | NF-01 to NF-03 |

Build in that order. Phase 00 must be finished before anything else, because every screen uses its tokens and components. Phase 01 comes next because every tab screen sits above the capture bar.

## Where the pictures are

Every task names a reference image and a screen number, like "`screens/2-today.png`, screen 02". The number is the black badge above each phone in the image. Open the image and look at that phone before writing code. Match the layout, sizes and copy. If the written spec and the image disagree, the written spec wins.

| Image | Screens |
| --- | --- |
| `docs/ui/screens/1-onboarding.png` | 01 to 19 |
| `docs/ui/screens/2-today.png` | 01 to 21 |
| `docs/ui/screens/3-food.png` | 01 to 15 |
| `docs/ui/screens/4-train.png` | 01 to 15 |
| `docs/ui/screens/5-you.png` | 01 to 14 |
| `docs/ui/screens/6-deeper-details.png` | 01 to 15 |
| `docs/ui/look/light-and-dark.png` | Today, Food, Train, Progress in light and dark |

The mockup HTML in `docs/ui/source/*.js` has exact pixel values for every element, if a picture is unclear.

## Rules for the model (read before every task)

1. **Read `AGENTS.md` first.** Its rules apply to every task. The most important ones are repeated here.
2. **One task per branch and commit.** Branch from fresh `main` as `feat/ui-<task-id>` (for example `feat/ui-td-02`). Use Conventional Commits, for example `feat(home): rebuild Today hero card (TD-02)`.
3. **Keep the logic.** Every screen already works. You are changing how it looks and how it is laid out, not what it does. Keep every hook, store, repository call, navigation route and analytics event. If a task says "keep", do not touch it.
4. **Use tokens, never hex.** Colours come from `useColors()` / `getColor()` and the families added in F-01. Spacing comes from `space`, radius from `radius`. A hex value in a component is a bug.
5. **Use the shared components.** Check `components/ui/` before writing any button, card, row, chip, sheet or toggle. Phase 00 upgrades them. Never write a one-off copy of one.
6. **Keep test IDs.** Keep every `testID` and `screenTestId` exactly as it is. Maestro flows in `.maestro/` depend on them. If you move an element, move its `testID` with it.
7. **Copy is exact.** Use the strings in the task. Sentence case. No exclamation marks, no "Oops", no "Please". Buttons start with a verb.
8. **No red, no green-for-good, no moral words.** Never say "bad", "cheat", "fail" or "over budget". Going over a target is shown in ink with a number, like "+210".
9. **No new npm packages** unless the task says so. If one is needed, say why in the commit message.
10. **Files under 400 lines.** If a screen grows past that, split it into components in `components/<feature>/`.
11. **Pure logic goes in `lib/`** with a sibling `*.test.ts`. No JSX in `lib/`.
12. **If something in the task does not match the code** (a hook has a different name, a component does not exist), stop and search with Grep. Do not invent a name. If you still cannot find it, write a short note in the PR description and build the closest correct thing.

## Definition of done (every task)

- `npm run typecheck` passes with zero errors.
- `npm run lint` passes with zero errors.
- `npm test` passes; new pure functions have tests.
- The screen matches the reference image in light mode, and dark mode looks right using the dark tokens.
- Every interactive element has an accessible name (`accessibilityLabel` when it has no visible text) and a touch target of at least 44 × 44.
- Text sizes from 100% to 200% do not clip or overlap. Rows wrap instead.
- Empty, loading and error states from the task are all built.
- If an Android phone is attached (`adb devices`), take a screenshot with `adb exec-out screencap -p > /tmp/screen.png` and compare it to the reference. Never start an emulator.

## Task format

Every task uses the same headings:

- **Reference**: the image and screen number.
- **Route / files**: where the code lives. "New" means create it.
- **Keep**: hooks, logic and IDs that must not change.
- **Layout**: top to bottom, with tokens.
- **Copy**: exact strings.
- **Behaviour**: what each tap, swipe or change does.
- **States**: empty, loading, error and other variants.
- **Done when**: a checklist specific to this screen.

## Prompt to give the model

```
You are implementing one task from the Ripe UI redesign.

Read, in this order:
1. AGENTS.md
2. docs/ui/roadmap/README.md (the rules and definition of done)
3. docs/ui/roadmap/<phase file>.md, only the section for task <TASK-ID>
4. The reference image named in the task

Then:
- Search the code for every file and hook the task names before editing.
- Make only the changes this task asks for.
- Run npm run typecheck, npm run lint and npm test, and fix every error.
- Reply with the files you changed, what you could not match, and anything you were unsure of.
```

## Owner decisions (all made)

Every feature that changes how the product behaves has been approved, and its logic is already built and tested. Tasks name the functions to call; build the screen on top of them and do not rewrite the logic. Decisions that shape the screens:

- **No data export, ever.** Do not add an export row, button or file.
- **One scan screen.** Food, barcode, label and menu are modes of one camera (TD-04), not separate screens. Menu is Ripe Pro.
- **Family = linked accounts.** Everyone keeps their own plan; the head sees percentages for members who share them; the cook gets one combined prep list (NF-01, NF-02). Never show one member's weight or body data to another.
- **Streaks pause, never reset,** for breaks the user comes back from and for a paused plan (DT-04, DT-05).
- **Units:** one metric/imperial switch; no stone, no kJ (YU-09).
- **Progress photos stay on the phone.** They are never uploaded (NF-03).

## Waiting for owner

Every building task is done. What is left needs a decision:

- **Style rules (F-14):** written on the branch `docs/ui-style-rules`. They change `AGENTS.md`, so they need a review before merging.
- **Exact alarms (Android):** reminders and "Rest's over" can arrive late, because Android groups ordinary alarms. On time needs the exact-alarm permission, which Google Play reviews.
- **Logging from a notification with the app closed:** needs `expo-task-manager`, a new native package. Today the button opens Ripe and logs there.
- **Pasting a recipe link on import without typing:** needs a clipboard package.
- **Pregnant or breastfeeding:** should it be a choice in onboarding with a "no weight loss" rule? Today only a note to ask a doctor covers it.
- **Terms, Privacy and help pages:** there are none to link to yet.

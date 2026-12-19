# Phase 05: Train

Reference image: `docs/ui/screens/4-train.png` (screens 01 to 15). Mockup source with every string: `docs/ui/source/train.js`.

**Keep for every task in this phase:** `context/WorkoutSessionContext.tsx` (all session state, timers, set logging), `useWorkoutPlan`, `usePlanRoutines`, `generateWorkoutPlan`, `planToday`, `workoutCatalog`, `exerciseDemos`, `useWorkoutVoiceInput`, `voiceWorkoutStorage`, every `testID` and analytics event.

**Big files:** `components/workout/session/ExerciseCard.tsx` is 843 lines and `ActiveWorkoutModal.tsx` is 502. Split them while restyling (for example `SetRow.tsx`, `SetEntry.tsx`, `ExerciseHeader.tsx`), each under 400 lines. Move code, do not rewrite it.

**Workout colour:** the train family (tint, data, ink). Done states use ink, not train.

---

## TR-01 · Train, before a plan (screen 01)

**Files:** `app/app/(tabs)/workout.tsx`, `components/workout/WorkoutEmpty.tsx`.

**Layout:** `Title size="screen"` "Train". A card: train `IconTile` 52 `DumbbellIcon`, headline 22/28 800 "A workout plan that fits your week and your joints", lead built from the profile: "3 days, 45 minutes, built around your knees and lower back." (write `planPitch(profile)` in `lib/workout/` with tests: no injuries → "built for your level"; one injury; two injuries), primary "Build my plan" → TR-02. Card with two rows: grey tile `PencilIcon` "Log a workout you did" / "Type, say or pick exercises" → empty session (`WorkoutSessionContext` start with no routine); grey tile `PlayIcon` "Try a 20-minute starter" / "Full body, no equipment" → start the starter routine from `workoutCatalog` if one exists, else hide. `CaptureBar` with placeholder "e.g. bench 3 × 8 at 50 kg", tab bar.

---

## TR-02 · Plan setup (screen 02)

**Files:** `app/app/(workout)/generate.tsx`, `components/workout/WorkoutSetupModal.tsx`, `workoutOptions.ts`.

**Layout:** `ModalHeader` "Your workout plan". Labels 13/700 `textSecondary` above each group:
- "Goal": `SegmentedControl` "Lose fat", "Build muscle", "Get fitter".
- "Which days?": seven 44 round day chips M T W T F S S (selected ink). At least one day. Saves `profile.data.trainingWeekdays` (0 = Sunday) and sends `trainingWeekdays`; the plan gets one day per picked weekday and `plan.weekdays`.
- "Time per workout": `SegmentedControl` "20 min", "30 min", "45 min", "60 min".
- Card of rows with chevrons: "Equipment" / "Dumbbells to 12 kg, bench, bands" → TR-03; "Avoid" / "Knees, lower back" → the injuries picker from onboarding; "Level" / "Intermediate · 12 push-ups" → the push-ups step from onboarding.

Pre-fill everything from the profile (owner decision: no Home/Gym/Both choice; equipment says it all). Footer primary "Build my plan". Generating state: OB-16 style with steps "Picked exercises for your equipment", "Left out moves that load your knees", "Set weights from your level", "Spread 3 days across your week".

---

## TR-03 · Equipment (screen 03)

**Files:** `components/workout/EquipmentPicker.tsx`, `components/workout/equipment/*`, `lib/workout/equipment.ts`, `workoutEquipment.ts`.

**Layout:** `ModalHeader` "Equipment". Single-choice presets (`Choice`): "Full gym" / "Machines, racks, cables, free weights"; "Home with dumbbells" / "Dumbbells, a bench, resistance bands"; "No equipment" / "Bodyweight only". Picking a preset selects its items below. Section "Fine-tune": chips with a check icon when on (Dumbbells, Adjustable bench, Resistance bands, Pull-up bar, Kettlebell, Barbell, Yoga mat; use the real list). Card "Heaviest dumbbell" / "So we never ask for more" + `Stepper` "12 kg" (step 1 kg up to 10, then 2 kg), shown when Dumbbells is on. Saves `profile.data.maxDumbbellKg`; `usePlanRoutines` already caps targets with `capToDumbbells` (`lib/workout/dumbbellCap.ts`), which adds reps instead of weight. Footer primary "Save".

If the user changes chips after picking a preset, the preset shows as none selected.

---

## TR-04 · Train (screen 04)

**Files:** `app/app/(tabs)/workout.tsx`, `WorkoutPlanHeader.tsx`, `WorkoutPlanSkeleton.tsx`, `session/RoutineCard.tsx`, `session/WorkoutHistoryCard.tsx`.

**Layout:**
1. `Title size="screen"` "Train" + 44 round `ChartBarIcon` → TR-15.
2. **Today card:** overline "TODAY", name 22/800 "Upper body push", meta "5 exercises · about 45 min", train tile 48 right. The first three exercises, each on a row with a 1px `fill` top border: name 15/600 left, "3 × 10 · 12 kg" 14/500 right. Then "and 2 more". Primary with `PlayIcon` "Start workout" → TR-05. If a session is running: "Resume workout" instead. On a rest day (`planToday(...).rest`, from the picked weekdays) the card says "Rest day" / "Next: Upper body push on Thursday" with a secondary "Train anyway".

**Period days:** when `periodDayOf(now, cycleLog)` (`lib/workout/periodDay.ts`) returns an entry, add a chip under the Today card "Lighter session today?"; tapping it starts `gentlerSession(day, entry)` instead (fewer sets, no jumping). Offer only, never switch on its own.

**20-minute starter:** a card row "Short on time?" / "20 min, no equipment" → starts `starterWorkout({ injuries, canPushUp, lowImpact })` (`shared/planning/starterWorkout.ts`). Also shown as the whole Today card for someone with no plan yet (TR-01), and the target of the weekly report's "Add a 20-minute session".
3. **Week card:** 7 columns, each: day letter 12/500, a 36 circle, a word 11/600. Done = ink circle with white check, "Done". Today = white circle with 2px ink ring and dumbbell icon, "Today". Planned = train tint with train ink dumbbell, "Plan". Rest = `fill` empty circle, "Rest". Write `weekStatus(plan, history, today)` in `lib/workout/` with tests.
4. Section "Routines" with a text link "New" → TR-13. Card of routine rows: train tile, name 16/600, "5 exercises · Mon, Thu", chevron → TR-05 for that routine.
5. Section "Recent" with the last 2 workouts from `WorkoutHistoryCard` and "See all" → TR-14.

---

## TR-05 · Workout preview (screen 05)

**Files:** routine detail (find where `RoutineCard` navigates; if there is no preview screen, add `components/workout/session/WorkoutPreview.tsx` shown before `ActiveWorkoutModal` starts).

**Layout:** `ModalHeader` with the routine name and a more (⋯) button (Edit routine, Duplicate, Delete with Undo). Meta row: `ClockIcon` "45 min", "5 exercises", "Home". Card: water tile `FlameIcon` "Warm-up" / "5 min · arm circles, band pull-aparts" (minutes from `plan.warmUpMinutes`, default 5). Card of exercises: train tile, name, "3 × 10 · 12 kg", swap button → TR-09. Tap a row → TR-08. `text` "+ Add exercise" → `ExercisePickerModal`. Footer primary `PlayIcon` "Start workout". Changes here apply to this session only unless saved via "Edit routine".

---

## TR-06 · Logging a set (screen 06)

**Files:** `ActiveWorkoutModal.tsx`, `ExerciseCard.tsx` (split it).

**Layout:**
- Header: collapse button (`ChevronDownIcon`, minimises to TR-10), the elapsed time 17/800 tabular in the centre, secondary small "Finish" on the right.
- "Exercise 1 of 5" 13/500, name 26/32 800.
- Chips: `PlayIcon` "How to" → TR-08; `ArrowLeftRightIcon` "Swap" → TR-09.
- A card: done sets as rows ("Set 1" 13/500 width 44, "12 kg × 10" 16/600, 24 ink check). The current set has a `#FAFAF7` (dark: `fill`) area: "Set 3" 13/700 ink and "Last time: 12 kg × 9" on the right; two boxes side by side (`surface`, radius 20, card shadow): the value 32/800 + unit ("kg", "reps"), and − / + buttons 40 round under it. Steps: weight by the exercise's increment (default 2.5 kg, 1 for dumbbells under 10), reps by 1. Tapping the value opens the number pad. Primary with check "Done" logs the set and starts rest (TR-07).
- Below the card: "Next: Seated shoulder press, 3 × 10" 13/500.

Pre-fill the set from the last session of this exercise; if none, from the plan. Bodyweight exercises show only reps. Timed exercises show a timer box instead of reps.

**Undo:** tapping a done set's check un-does it (no dialog).

---

## TR-07 · Rest (screen 07)

**File:** `RestTimerBar.tsx` (keep the timer logic; this is a new full-screen view of it, plus the existing bar when minimised).

**Layout:** full screen ink (`#17171B` in both themes). "REST" 15/700 at 70% white. A 220 ring, stroke 12, track `#2E2E33`, progress white, counting down. Time 64/800 tabular, letter spacing -2. Buttons "−15 s" and "+30 s" (secondary, background `#2E2E33`, white text). Spacer. A card `#26262B` radius 22: "UP NEXT · SET 3 OF 3" 13/600 70%, exercise 18/800, "12 kg × 10" 15/500 80%. Primary white with ink text "Skip rest".

At 0: haptic, then go back to TR-06 automatically. Swiping down shows TR-06 with the small rest bar. Under reduced motion, the ring updates without animation.

---

## TR-08 · How to do it (screen 08)

**File:** `session/ExerciseDemoSheet.tsx`, `lib/workout/exerciseDemos.ts`.

**Layout:** bottom sheet from y = 110 over a scrim. A 210-high train tint box with the demo (looping video or GIF if `exerciseDemos` has one; else a static picture) and a white pill "Looping" with a play icon (tap pauses). Name 20/800. Three numbered cues (24 ink circles with white 12/800 numbers, text 15/22 500). A card "You should feel it in" (700) + "Chest, front shoulders". Two secondary buttons "Easier version" / "Harder version" (swap this exercise for the session, toast with Undo; hide if the catalog has no progressions).

---

## TR-09 · Swap an exercise (screen 09)

**File:** `session/ExercisePickerModal.tsx`.

**Layout:** `ModalHeader` "Swap bench press". Search field "Search all exercises". Overline "SAME MUSCLES · YOUR EQUIPMENT". Card of alternatives: train tile, name, a reason ("Bodyweight · easier on wrists with handles"; build from equipment and injury tags in `workoutCatalog`; if no tags, show the equipment only). Under the list, a `SegmentedControl` "Just today" / "Always" (Always updates the routine). Tap an alternative = swap and close, toast "Swapped for push-ups" with Undo.

Filter: same primary muscle, equipment the user has, and no conflict with the user's injuries. Put the filter in `lib/workout/swapCandidates.ts` with tests.

---

## TR-10 · Workout running, on Today (screen 10)

**File:** `session/ActiveWorkoutMiniBar.tsx` and the tab layout (see N-04 in phase 01).

**Layout:** a bar 16 from the sides, above the capture bar: ink background, radius 22, padding 10 / 10 / 10 / 16. Train tile 36, then two lines: "Upper body push · 18:32" 14/800 white, "Resting · 0:41 · then shoulder press" 13/500 at 75% (or "Set 3 of 3 · bench press" when not resting). A 40 round `#2E2E33` button with a chevron. The whole bar opens TR-06 (or TR-07 while resting). Shown on every tab while a session is running.

---

## TR-11 · Saying your sets (screen 11)

**Files:** `app/app/(workout)/voice-log.tsx`, `components/workout/voice/VoiceReviewWorkoutCard.tsx`, `useWorkoutVoiceInput`.

Same sheet as TD-07 with a train-data dot. Transcript 24/32 700. Card of parsed exercises: train tile, "Goblet squat", "3 × 8 · 40 kg", check. Buttons "Cancel" and "Add 5 sets" (count of sets). If a session is running, sets go into it; otherwise they are saved as a finished workout for today (keep what the code does today).

Accepts `text` param from the capture bar (skip listening, go straight to the parsed card).

---

## TR-12 · Workout done (screen 12)

**File:** `session/WorkoutCompletedModal.tsx`.

**Layout:** top padding 90. A 64 train tint square, radius 20, train ink check 30. `Title size="question"` "Upper body push, done". Three small cards: "Time" / "46 min", "Sets" / "15", "Volume" / "3,240 kg". A card with carbs tile `StarIcon`: the best highlight, e.g. "Shoulder press: 10 kg, up from 8" / "Your first increase in 3 weeks". Write `workoutHighlight(session, history)` in `lib/workout/` with tests (weight up, reps up, first time, longest, none → hide the card). "How hard was it?" + `SegmentedControl` "Easy", "Just right", "Too hard" (save as `rpe`, mapping 3 / 6 / 9, in `sessionTypes`). Primary "Done". `text` "Add a note".

No confetti, no animation beyond the normal screen transition.

---

## TR-13 · New routine (screen 13)

**File:** `session/CreateRoutineModal.tsx` (455 lines: split it).

**Layout:** `ModalHeader` "New routine" with a secondary small "Save" on the right. A card with the name input 20/800, placeholder "e.g. Pull day". Card of exercises: drag handle (three 14 × 2 lines at 50%), name, "3 × 10", and a `Stepper` for sets. Tap the row to set reps and weight. Secondary large `PlusIcon` "Add exercise" → `ExercisePickerModal`. "Repeat on": seven 44 day chips.

**Accessibility:** dragging needs a non-drag way: long press shows "Move up" / "Move down" actions (`accessibilityActions`).

Save with no name: use "Routine 1" etc. Save with no exercises: toast "Add at least one exercise" and stay.

---

## TR-14 · History (screen 14)

**Files:** history list (find where `WorkoutHistoryCard` is listed; if only on the Train tab, add `app/app/(workout)/history.tsx`).

**Layout:** `ModalHeader` "History". Card: "This month" / "11 workouts" 24/800 and "Total" / "8 h 20" on the right. Sections by week ("THIS WEEK", "LAST WEEK", then "8 TO 14 DEC"), each a card of rows: train tile (water tile `FootprintsIcon` for walks/cardio from Health), name 16/600, "Thu · 46 min", and the highlight 13/700 if any (from `workoutHighlight`). Chevron → the full log (existing detail view).

---

## TR-15 · Strength and body (screen 15)

**Files:** `app/app/(workout)/statistics/bodyweight.tsx`, `components/workout/charts/*`, `lib/workout/chart/*`.

**Layout:** `ModalHeader` "Progress". A horizontal row of chips (scrolls): the user's main lifts + "Bodyweight". Card: "Best set", "10 kg" 32/800 + "× 10 reps"; `LineChart` 110 high (ink line, no area fill); month labels; a sentence "Up 4 kg in 10 weeks. Steady, keep going." from `liftTrendNote(points)` in `lib/workout/` with tests (up, flat, down → "A dip is normal. Sleep and food often explain it.", too little data). `SegmentedControl` "1 month", "3 months", "Year". Card rows: "Push-ups in a row" / "12 → 18" (from onboarding vs latest, if tracked), "Workouts per week" / "2.8 on average".

**Done when (phase):**
- [ ] A full workout can be done one-handed: start, log every set with Done, rest, finish, rate.
- [ ] Leaving the app mid-workout and coming back keeps the timer and sets (existing behaviour).
- [ ] `ExerciseCard`, `ActiveWorkoutModal` and `CreateRoutineModal` are each under 400 lines.

---

## As built: where this differs

- **TR-01:** "Try a 20-minute starter" and "Short on time?" open the same no-equipment starter workout.
- **TR-02, 03:** the old free-text note about limits is gone; "Avoid" and the equipment list cover it.
- **TR-04, 14:** preview, history and one finished workout are routes of their own.
- **TR-05, 08:** a swap after some sets are done keeps those sets under the old name. Removing, swapping and deleting all offer Undo.
- **TR-06:** the line "Exercise 2 of 8" opens the exercise list, which also renames the workout, adds an exercise and discards it. "More" holds the kind of set, one set more or less, the plates, and Remove.
- **TR-07:** rest runs on the clock, so it stays right while another app is open.
- **TR-11:** voice logging stays a screen, not a sheet. With a workout running, its sets go into that workout. Effort and kind of set are no longer edited there. The capture bar hint stays "e.g. bench 3 × 8"; a longer one wraps.
- **TR-13:** a routine no longer has a colour or notes.
- **TR-15:** "Push-ups in a row" is left out: the count is only asked once, at the start.
- The old Add tab is deleted. Everything it did is on the capture bar, Train and Progress.

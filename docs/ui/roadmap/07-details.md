# Phase 07: Deeper details

Reference image: `docs/ui/screens/6-deeper-details.png` (screens 01 to 15, each with design notes beside it). Mockup source with every string and note: `docs/ui/source/details.js`. **Read the notes next to each screen in the image.** They are the requirements.

These are the small things that make the app feel cared for. Some are new features, marked **NEW FEATURE**. The owner approved all of them, and their logic is already built and tested: each task names the functions to call. Build the screen; do not rewrite the logic.

**Rules for every new feature here:**
- All decisions (when to show, what numbers) go in pure functions in `lib/<feature>/` with a sibling `*.test.ts`. The component only renders.
- Each one has a "seen" flag in MMKV via a repository (`settingsRepository` or a new small one), so it shows once, not every launch.
- Never shame, never warn about food. Words like "bad", "cheat", "failed", "missed" are banned.

---

## DT-01 · See your future self (screen 01) · NEW FEATURE

**Where:** a new route `app/app/(home)/future-self.tsx`, opened from the "Your journey" card in Progress (TD-20). Not on Today.

**Layout:** `ModalHeader` "You at your goal". A 400-high card with the character (height 330) and an ink pill top-left "72 kg · around February". A slider under it (track 4 high `#DCDCD8`, filled part ink, 24 white thumb with a soft shadow) from today's weight to the goal weight; labels "Today · 77 kg" and "Goal · 68 kg". Three small cards (height 96): "Now", "Feb", "April" with the character at each step (selected: 2px ink ring); tapping one moves the slider.

**Logic (built):** `futureSelfSteps({ data, nowKg, bodyFat, start: data.phaseStartedAt, now })` in `lib/body/futureSelf.ts` returns `{ weightKg, at, look }` for today, each change of picture band, and the goal (one step when keeping weight or after the goal). `bodyFat` comes from `assessBody`. Show each `look` with `getAvatar` / `getTwinAsset`; never invent in-between pictures. The three cards are the first, a middle and the last step.

**Accessibility:** the slider is `adjustable` with `accessibilityValue` "72 kg, around February"; the three cards are the non-drag alternative.

---

## DT-02 · A milestone that means something (screen 02) · NEW FEATURE

**Where:** shown once, full screen, after a weigh-in that crosses a milestone.

**Milestones:** 5%, 10%, 15% of starting weight lost (for weight loss), and goal reached (that one is DT-14). Built: `milestoneReached({ goal, startKg, previousTrendKg, newTrendKg, shown: getShownMilestones() })` in `lib/progress/milestones.ts` (trend from `trendWeightAt`, `lib/progress/trendWeight.ts`); after showing, `markMilestoneShown(pct)` (`lib/db/repositories/milestoneRepository.ts`). Title and lead from `milestoneCopy(pct, startKg, nowKg, weeks)`.

**Layout:** a 260 ring (track `fill`, progress ink, stroke 10) with the current character (height 280) in front. Overline "MILESTONE · 1 OF 4". `Title size="question"` "You've lost 5% of your body weight". Lead: "80.4 to 76.4 kg in 7 weeks." plus `milestoneSentence(profile.data.lifestyleConditions)`. Footer primary "Keep going", `text` "Share privately" (system share sheet with a plain image or text, no numbers unless the user turns them on). No confetti.

---

## DT-03 · A plateau, explained (screen 03) · NEW FEATURE

**Where:** a card at the top of Progress (TD-20) while a plateau is detected. Also a one-line note on the Today weight mini card: "Steady for 12 days. Normal." (13/500).

**Logic (built):** `detectPlateau({ weighIns, now, goal, loggedDays })` in `lib/progress/plateau.ts` returns `{ days, aroundKg }` or null. The note is `plateauNote(periodNear)`, with `periodNear` from `isWaterDay(now, periods)` (`lib/body/cycle.ts`) when the period log is on. "Eat 100 kcal less" uses `plateauTrim(calories, calorieFloor(sex))`, then `applyAdaptationTargets({ ...targets, calories: to })`; Undo puts the old target back.

**Layout:** card: overline "12 DAYS AT ABOUT 76.4 KG", 20/26 800 "This is normal, and it usually breaks on its own", a `LineChart` 100 high of raw weigh-ins with the trend, note from `plateauNote`. Card row: fiber tile `RulerIcon` "Waist" / "83 → 82 cm in the same 12 days" (only if there are waist entries in the window). Card "What would you like to do?" with two `Choice`s: "Keep going as I am" / "Recommended. Check again on Monday" (selected), "Eat 100 kcal less" / "2,100 → 2,000 a day". Picking the second asks nothing more: it lowers the target (respecting the safety floor), toast with Undo.

---

## DT-04 · Coming back after a break (screen 04) · NEW FEATURE

**When:** app opened when `daysSinceLastLog(meals, now, rollover) >= COMING_BACK_AFTER_DAYS` (`lib/home/comingBack.ts`).

**Layout:** top padding 80. `CharacterAvatar` 72. `Title size="question"` "Good to see you again". Lead "You were away 5 days. Nothing is lost: your streak is paused at 12." Card "Fill in the days you missed?" with `Choice`s: "Mostly my usual meals" / "We'll add your usual day for each, editable" (selected); "Leave them empty" / "They won't count toward averages". Footer primary "Start today".

**Logic (built):** "Start today" calls `fillMissedDays("usual" | "empty")` (`lib/home/applyComingBack.ts`). Either way the missed days become skipped days, so the streak pauses instead of resetting and the weekly report leaves them out. "usual" also logs each slot's usual meal on each missed day, marked `estimated` (shown as "Estimated" on the meal). The streak number in the lead is `useStreak().current`.

---

## DT-05 · Pausing the plan (screen 05) · NEW FEATURE

**Where:** a "Pause my plan" row in YU-01's Goal card menu, and from the coach.

**Layout:** `ModalHeader` "Pause my plan". `Title size="question"` "Take a break, keep your progress". Reason chips (single): "Unwell", "Travelling", "Festival", "Busy week", "Something else". Card "WHILE PAUSED": "Target" / "2,100 → 2,550 kcal, to recover" (maintenance), "Reminders" / "Off", "Streak" / "Frozen at 12 days", "Workouts" / "Skipped, no catch-up". "Restart on" + `SegmentedControl` "In 3 days", "Monday", "Pick a date" (max 4 weeks). Footer primary "Pause until Monday" (label follows the choice).

**Logic (built):** the footer calls `startPlanPause(reason, restart)` (`lib/plans/pauseActions.ts`) with `restart` `{ kind: "in_3_days" }`, `{ kind: "monday" }` or `{ kind: "date", day }`; `restartDay` (`lib/plans/planPause.ts`) gives the label date and keeps it within 4 weeks. While paused the day target is maintenance (`useDayCalorieTarget`), reminders stop (only the trial reminder still goes out), and the streak is frozen. `startPlanPauseWatcher` turns it back on by itself on the restart day; Today then shows the welcome card (`pauseEndedToday()`). "End pause now" on the You tab calls `endPlanPause()`. Logging still works. "Travelling" also offers the chip "Also use simpler meals", which turns on travel mode.

---

## DT-06 · Festival week (screen 06) · NEW FEATURE

**Where:** a carbs tint card at the top of Food (FD-07) and Today, shown 5 days before a festival.

**Logic (built):** the calendar and `festivalBanking` are in `shared/nutrition/festivals.ts`. The card shows when `festivalOffer()` (`lib/mealPlan/festivalWeek.ts`) returns an offer; "Sounds good" calls `acceptFestivalOffer(offer)` (Undo: `removeDayAdjustments(offer.key)`), "No thanks" calls `declineFestivalOffer(offer)`. The numbers in the text come from the adjustments (`getDayTargets().adjustments` with that id). Which festivals the user keeps: `getKeptFestivals` / `setKeptFestivals` (`lib/db/repositories/festivalRepository.ts`), as chips in YU-02. Add each new year's dates to `FESTIVAL_DATES` before it starts and change the year in the "has a 2027 date for every festival" test to match.

**Layout:** card: overline "DIWALI IS ON THURSDAY", 20/26 800 "We've made room for it", 14/20 500 "100 less on the 4 days before, so Thursday and Friday have 600 extra each. Your month stays on track." Buttons: small primary "Sounds good", chip "No thanks". Card "This week, per day" with `BarWeek` (festival days taller, ink). Section "Quick add": chips with festival sweets and kcal ("Kaju katli 46 each", "Gulab jamun 150 each", "Laddoo 185 each", "Namak para 130 a bowl"); tap logs one at once with toast + Undo.

---

## DT-07 · Reading a restaurant menu (screen 07) · NEW FEATURE

**Where:** the "Menu" mode of the one scan screen (TD-04). Ripe Pro only.

**Built:** `scanMenu(photoUri, menuScanContext({ targetKcal, targetProtein, eaten, diet, allergies }))` (`lib/api/client.ts`, `lib/meal/menuScanContext.ts`) returns `{ picks, note? }` (`MenuScanResponse` in `shared/api.ts`). A free user gets a "forbidden" error: show the Pro sheet.

**Layout:** the menu photo on top (300 high). A sheet from y = 270: "1,120 kcal left today" 13/500, "Best picks for you" 20/800. Card of up to 3 picks: tile, name, "6 pieces · 360 to 420 kcal" (always a range for restaurant food), and the reason 13/700 ("45 g protein", "Pairs well with 1 roti"), and a 36 "+" button that adds it to the planned dinner. A note "Butter chicken fits too, at about 700 kcal; skip the naan." when the API returns one. The menu photo can highlight picked lines if the API returns their boxes; otherwise no highlight.

---

## DT-08 · Swipe and long-press (screen 08)

**Where:** every meal row on Today (`HomeRecentlyLogged`) and Food.

**Swipe left:** reveals an 84-wide dark button (`#2B2C31`, white `Trash2Icon` 18 + "Delete" 12/700). A full swipe deletes at once; toast "Snack deleted" with Undo. Use `react-native-gesture-handler`'s `Swipeable` (already in Expo; check `package.json`).

**Long press:** the row lifts (scale 1.02, bigger shadow), the rest dims (scrim 28%), and a menu card (width 250) opens under it: `RepeatIcon` "Copy to tomorrow", `ArrowLeftRightIcon` "Move to dinner" (opens slot picker), `StarIcon` "Save as usual snack", `PencilIcon` "Change amount", `Trash2Icon` "Delete". Haptic on open. Use `components/ui/Popover.tsx` if it can anchor to a row.

**Accessibility:** add the same actions as `accessibilityActions` on the row, so screen reader users get them without gestures. Every action also exists in TD-11's more menu.

---

## DT-09 · Portions you can picture (screen 09)

**Where:** TD-14 (one food), for foods that have size options. Start with roti / chapati / paratha.

**Layout:** "Which size are your rotis?" 16/700. Three discs drawn to real size on screen (15, 18, 22 cm diameter scaled with `PixelRatio` so they match physical size; cap at screen width), labels "Small" / "15 cm · 70 kcal", "Medium" / "18 cm · 100 kcal", "Large" / "22 cm · 140 kcal". Selected: 3px white then 2px ink ring. Card "How many?" + `Stepper`. "Handy measures": four small cards (icon 22, name 13/700, amount 11/500): "1 katori" / "150 ml", "1 glass" / "250 ml", "1 tbsp" / "15 ml", "1 palm" / "about 100 g". Summary 13/500 centred: "2 medium rotis · about 80 g · 200 kcal".

**Logic:** `lib/meal/portions.ts`: unit conversions (katori, glass, tbsp, tsp, palm, piece by size) to grams and ml, with tests. Remember the chosen size per food in `foodShortcutsRepository` (or a new small repository) so next time "Roti" defaults to "Medium".

---

## DT-10 · Widgets on the home screen (screen 10)

**Files:** `lib/widgets/CaloriesLeftWidget.tsx` (exists). Read how it is registered before adding more.

**Widgets:**
1. **Calories left** (exists, restyle): white (dark `#1B1B1F`) radius 24, "Left today" 12/500, the number 28/800, a 44 ring, three 5-high macro bars.
2. **Water** (new): "Water", "1.2 of 2.5 L" 28/800, a 44-high water tint button with "+ Glass" (adds 250 ml without opening the app, if the widget library supports click actions; otherwise it opens the app straight to the water sheet).
3. **Usual meal** (new, wide): slot tile, "Usual breakfast?" 14/800, "Poha with peanuts · 320" 12/500, a small "Log" button.
4. **Rest timer** (new, notification): during a workout, an ongoing notification "Rest · 0:41" / "Next: shoulder press, 10 kg × 10" with a "Skip" action. Use the notification library the app already has.

Each new widget is its own task. Widgets follow the phone's light or dark mode.

---

## DT-11 · Logging from a notification (screen 11)

**Files:** `lib/notifications/*` (planner, `useNotificationRoutes.ts`).

**Behaviour:** meal reminders carry the usual meal: title "Same lunch as usual?", body "Dal, 2 rotis and curd · 445 kcal", actions "Log it" and "Something else". "Log it" logs in the background (notification category action) and replaces the notification with "Lunch logged" / "1,120 kcal left · 73 g protein to go" (dismiss after a few seconds). "Something else" opens the app with the capture bar focused for that slot. If there is no usual meal for the slot, send the plain reminder.

`usualMealFor(slot, history)` in `lib/meal/` with tests (needs 3+ logs of the same meal in the last 14 days).

---

## DT-12 · Large text, still easy (screen 12)

**Where:** every screen. This is a check, not a screen.

**Rules:**
- Never set `allowFontScaling={false}`. Cap with `maxFontSizeMultiplier` only on tab labels (1.3) and the big hero numbers (1.5).
- At font scale ≥ 1.3 (`useWindowDimensions().fontScale`), rows that sit side by side stack: macro cards go one per row, the two mini cards stack, the capture bar hides the camera and mic buttons (still reachable from a + button).
- Numbers wrap; they never get cut with "…".
- Every pressable is at least 44 × 44 (use `hitSlop` when the visible part is smaller).

**Done when:** each tab screenshot at the largest system font size shows no clipped text and no overlapping controls. Attach the screenshots to the PR.

---

## DT-13 · Late-night logging (screen 13)

**Where:** Today, after 21:00 local time.

**Behaviour:** greeting "Good night" (update `greetingFor`). The hero says "160 kcal left · a good day" when the user is within 10% of target, else the normal text. A card for tomorrow's breakfast when the plan has one: overline "TOMORROW · BREAKFAST", name, prep note "Soak dal tonight · 2 min" (from `batchPrep` if any). Hide the "Up next" card and any coach or insight cards after 21:00. The capture bar placeholder says "Late snack?" and `mealTypeForTime` returns snack after 21:00 (check its current rule; change only with a test).

Do not force dark mode. It follows the phone (the mockup shows dark because most phones switch at night).

---

## DT-14 · Goal reached, what next (screen 14) · NEW FEATURE

**When:** the trend weight reaches the goal weight (±0.3 kg) for the first time.

**Layout:** top padding 56. A 300-high fiber tint card with the goal character (height 280) and a white pill "68.0 kg · 17 weeks". `Title size="question"` "You made it. Now let's keep it." Card with three radio rows: "Keep this weight" / "2,450 kcal a day · stay within 67 to 69 kg" (selected), "Get stronger" / "Small surplus, 4 workouts a week", "Lose a little more" / "Set a new goal" (opens YU-03). Footer primary "Start maintenance".

**Logic (built):** the check-in already switches to maintenance when the last step ends: it sets `goalReachedAt`, `goal: "maintain"`, the new targets and `maintainAroundKg`, and sends a plan notice of kind "goal". Show this screen for that notice (it comes once). The band text is `maintainBand(maintainAroundKg, trend).label` (`shared/nutrition/maintainBand.ts`). "Lose a little more" opens YU-03; "Get stronger" opens TR-02 with "Build muscle" picked.

---

## DT-15 · Camera access turned off (screen 15)

**File:** `app/app/(add)/camera.tsx` (permission denied branch).

**Layout:** `ModalHeader` "Snap a meal". A 72 `fill` square (radius 24) with `CameraIcon` 32 `textSecondary`. `Title size="question"` "Camera is off for Ripe". Lead "Ripe uses it only when you snap a plate or a barcode. Photos stay private." Secondary large "Open Ripe's camera setting" (`Linking.openSettings()`). Section "Log it another way": card rows with grey 44 icons: "Type it" / "\"2 rotis and dal\" is enough" (back + focus capture bar), "Say it" / "Handy while you cook" (TD-07), "Pick from gallery" / "Use a photo you took" (gallery picker, which needs no camera permission).

If the permission can still be asked (not permanently denied), the primary button is "Allow camera" and asks the system instead of opening settings.

---

**Done when (phase):** each task above is either shipped or listed in `docs/ui/roadmap/README.md` under "Waiting for owner" with the reason.

---

## As built: where this differs

- **DT-01:** the slider rests on a card's point when it comes close, so the pill and the card name the same month. The picture shrinks on short phones.
- **DT-03:** "Eat 100 kcal less" changes the target through `setTargets`, and Undo puts the old targets back.
- **DT-05:** the date is picked with a stepper. "Also use simpler meals" opens the travel sheet, which makes the simpler plan. The coach offers "Pause my plan" under its answer when the question is about being ill, away or needing a break (`wantsPause`).
- **DT-07:** "+" logs the dish (the middle of its range) instead of changing the plan. A menu gives no carbs or fat, so the calories left after protein are split evenly. Without a connection the screen says so and keeps the photo.
- **DT-08:** "Move to dinner" is "Move to another meal", which opens the meal picker. Swiping the meal list no longer changes the day: that gesture now deletes.
- **DT-09:** breads are drawn in proportion to each other, not at real size.
- **DT-10:** the calories widget has no quick-log buttons any more: the tap opens Today. A widget's water and meal buttons log without opening the app. The rest notification shows the time rest ends, because `expo-notifications` has no running clock, and only appears while Ripe is in the background.
- **DT-11:** "Log it" logs without opening Ripe, even when it is closed (`lib/notifications/backgroundLog.ts`). The notification then says what is left and has an "Undo" button. It stays until dismissed, because a closed app has no dependable timer to take it away.
- **DT-12:** lines of text drop their fixed height from 1.3 up, because Android scales large sizes less than small ones.
- **DT-13:** a late log counts as a snack only once dinner is logged. Night-shift days keep their own clock.
- **DT-14:** "Get stronger" makes a workout plan and promises no surplus. The button's label follows the choice.
- The calories left in "Dinner logged" and on the widgets now follow the day's target, so a pause, a trim or a festival counts there too.
- Left open overnight, the tabs start again on the new day (`useWakingDay`). What's typed in the capture bar stays.
- A tapped notification is answered once, even if the layout mounts again, so "Log it" can't log twice.
- The store review prompt waits until Today has been in view for 3 seconds and no full-screen moment is due.
- **Rest screen:** the dark panel starts below the status bar. The workout is a separate Android window that keeps the icon colour it opened with, so dark icons would sit on the dark panel.
- **Forgotten workouts:** finishing more than an hour after the last set ends the workout at that set (`workoutEnd`). After 12 hours the clock says "Not finished yet".

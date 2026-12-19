# Phase 03: Today and the screens inside it

Reference image: `docs/ui/screens/2-today.png` (screens 01 to 21). Mockup source with every string: `docs/ui/source/today.js`. If this file and the picture disagree, this file wins (same rule as the README).

**Keep for every task in this phase:** all hooks and their arguments, every API call, every `testID`, every analytics event, and the route params each screen accepts. If a screen shows data that the hooks do not provide, show only what is available and list the gap in the PR. Never add fake numbers.

**Shared pieces built in phase 00 that you will use:** `Surface` (cards, radius lg 26), `IconTile`, `MacroCard`, `ProgressRing`, `BarWeek`, `LineChart`, `FoodRow`, `Stepper`, `SegmentedControl`, `Chip`, `Button`, `ModalHeader`, `Toast` with Undo, `CharacterAvatar`, `CaptureBar`.

**Meal slot colours (use everywhere):** breakfast = carbs (`SunIcon`), lunch = fiber (`SoupIcon`), snack = protein (`AppleIcon`), dinner = train (`MoonIcon`). Put this mapping in one place: `lib/meal/mealSlotStyle.ts` exporting `mealSlotStyle(mealType) → { family, icon }`, with a test for each meal type and for an unknown type (falls back to `grey`).

---

## TD-01 · Today, first day (screen 01)

**File:** `app/app/(tabs)/index.tsx`. New `components/home/HomeFirstDay.tsx`.

**When:** no meals logged ever (`useAllMeals()` is empty). After the first log, show TD-02 forever.

**Layout (scroll, padding 20, gap 14):**
1. Date 13/600 `textSecondary` ("Monday, 1 December", from `Intl.DateTimeFormat`), then "Good morning" `Title size="screen"`. Greeting by hour: before 12 "Good morning", before 17 "Good afternoon", else "Good evening". Pure function `greetingFor(date)` in `lib/home/` with a test.
2. Card: the target (44/46 800) + "kcal to eat today" 14/500 on the left; `ProgressRing` 92 / stroke 9 at 0% with "eaten" under the percent on the right.
3. Card "Log your first meal" (20/800), three rows: grey 44 tile + name 16/700 + meta 13/500:
   - `CameraIcon` "Snap your plate" / "We read what is on it"
   - `PencilIcon` "Type it" / "\"2 rotis and dal\" is enough"
   - `MicIcon` "Say it" / "Handy while you cook"
   Each row is pressable: camera → `/app/(add)/camera`; type → focus the capture bar; say → open TD-07.
4. Card row: train `IconTile` 48 `DumbbellIcon`, "First workout: Full body" / "30 min · no equipment" (from `useWorkoutPlan`, first routine), chevron. Hide if there is no workout plan.
5. `CaptureBar` and tab bar below.

---

## TD-02 · Today (screen 02)

**File:** `app/app/(tabs)/index.tsx` and the home components it renders.

**Keep:** `HomeDaySelector` (day switching), `useDayWater`, `healthOsScore` (if you remove the score from view, keep the code path; do not delete it in this task), `HomeCheckIn`, `HomeDayComplete`.

**Layout top to bottom (gap 14):**
1. **Header row:** date 13/600 `textSecondary`, then the greeting `Title size="screen"`. On the right, the streak pill (`HomeStreakPill`): carbs tint background, carbs ink text 13/700, "12-day streak". Hide the pill when the streak is under 2.
2. **Hero card** (`HomeDailySummary`): the day's target comes from `useDayCalorieTarget(day)` (`lib/nutrition/useDayCalorieTarget.ts`), not straight from the profile: it already includes festival banking, "real thing" trims and a paused plan. When `change` is not 0, add a 13/500 line under the number with its reason ("Trimmed 150 for yesterday's treat", "Diwali: 600 extra", "Paused: maintenance"). When `pauseEndedToday()` (`lib/plans/pauseActions.ts`) is true, show a small card above the hero: "Welcome back. Your plan is on again." Left the kcal left (44/46 800, `AnimatedNumber`) + "kcal left of 2,100". Right `ProgressRing` 92 with "47%" and "eaten". Under them, three `MacroCard`s (Protein, Carbs, Fat): label 12/700, "37 / 110 g" 15/800, a 6-high bar in the family data colour on the family tint. Over target: say "1,120 kcal over" with the same number style, ring full, no red.
3. **Two mini cards side by side** (gap 10):
   - Water (`HomeWaterAdd`): "Water, L" 13/500, "1.2 / 2.5" 18/800; a 36 grey − button and a 36 water-tint + button (water ink icon). One tap adds 250 ml. Long press on + opens the existing water sheet.
   - Weight: "Weight", "77.0 kg", and "−0.4 this wk" 13/700 on the right. Tap opens TD-21.
4. **Up next card** (`HomeMealPlanCard`): `IconTile` 52 for the next slot, overline "UP NEXT · DINNER", name 16/700 "Paneer bhurji and rotis", meta "610 kcal · from your plan", small primary button "Log it". "Log it" logs the planned meal (keep the existing handler). Hidden when there is no meal plan.
5. Workout card (`HomeWorkoutCard`) only on days that have a planned workout: train tile, "Today: Upper body", "45 min · 6 exercises", small primary "Start".
6. **Eaten today:** section header "Eaten today" 20/800 + total kcal 13/500 on the right. One `Surface` holding `FoodRow`s (from `HomeRecentlyLogged`): tile by slot, name 16/600, meta "Breakfast · 8:10 AM", kcal right. Tap opens TD-11.
7. Bottom spacer = capture bar + tab bar height so the last row is not hidden.

**Remove from Today:** `HomeTrends` and `HomeJourneyCard` move to Progress (TD-20). Do not delete the components.

**States:** loading = `Skeleton` blocks in the same shapes; error loading meals = `ErrorBanner` "Couldn't load today's meals. Pull to try again." with pull-to-refresh.

---

## TD-03 · Typing a meal (screen 03)

Covered by N-03 in `01-navigation.md`. Check that the backdrop dims to 35% opacity and the sheet sits directly on the keyboard.

---

## TD-04 · Camera (screen 04)

**Files:** `app/app/(add)/camera.tsx`, `components/camera/*`.

**Keep:** permission handling, barcode detection (`onBarcodeScanned` → `/app/(add)/product`), gallery pick, the routing to `/app/(meal)/meal` with `photoUri`.

**One place for every scan (owner decision):** there is no separate barcode screen or menu screen. `CameraModeSwitch` gets four modes: "Food", "Barcode", "Label", "Menu" (extend `CameraMode` in `components/camera/CameraModeSwitch.tsx`). "Menu" is Ripe Pro only: for free users it shows the Pro sheet (YU-11) instead of switching; for Pro it takes a photo and opens DT-07.

**Layout:** full-bleed camera. Top-left close (44 round, white 90%, `XIcon` 18). Top centre a pill with the meal slot "Dinner" (tap cycles slots; use `MEAL_TYPE_OPTIONS`). A 300 × 300 frame of four white rounded corners (stroke 4). A pill at the bottom of the preview: "Fit the whole plate in the frame" (black 45% background, white 13/600). Bottom bar `#141414`, padding 22/30/40: left "Gallery" (44 round `#2E2E33` + label 12/600 white), centre shutter (76 ring 4px white, 60 white disc inside), and the mode switch (Food · Barcode · Label · Menu, white 13/700 text, the selected one on a white 20% pill) above the bar. In Barcode mode the frame is 300 × 180 and scanning is live, no shutter press.

**Permission denied:** keep the existing message and add two buttons: "Open settings" and "Type it instead" (goes back and focuses the capture bar).

---

## TD-05 · Check the photo (screen 05)

**Files:** `app/app/(meal)/meal.tsx`, `components/meal/Meal.tsx` (536 lines: split while you work, keep each file under 400), `MealItems.tsx`, `AmountStepper.tsx`, `AnalysingStatus.tsx`, `OilPill.tsx`.

**Keep:** `analyzeMeal` flow, the analysing state, oil level logic (`oilLevel`), alternatives.

**Layout:** photo at the top (300 high), close button top-left. A sheet over the photo from y = 270, radius 30, grabber. Inside:
1. "Dinner · 7:45 PM" 20/800 and on the right "Change" (`PencilIcon` 14 + 13/500), which opens the slot and time picker.
2. Card of foods: name 16/600, kcal 13/500 under it, and a `Stepper` on the right showing the portion in words ("1 bowl", "2", "½ bowl"). Changing a portion updates kcal at once.
3. **At most one question card** (carbs tint, no shadow): e.g. "Was the roti made with ghee?" with chips "Yes, +60" and "No". Use the existing oil question (`OilPill` / oil level); only show it when the analysis is unsure. Never show more than one question.
4. Spacer, then the total: "750 kcal" 22/800 and the macro line (three dots with "28 g protein" etc.).
5. Primary button "Log 750 kcal" (number updates live).

**Analysing state:** keep `AnalysingStatus`, restyled: spinner + "Reading your plate…" 16/700 + "Usually 3 to 5 seconds" 13/500.

**Error:** "Couldn't read this photo. Try again, or type what you ate." with "Try again" and "Type it instead".

---

## TD-06 · Logged, with undo (screen 06)

Covered by N-04. Also: the new row in "Eaten today" gets a soft highlight background (`#FAFAF7`, dark: `fill`) that fades out over 1.2 s. Respect reduced motion (no fade, just no highlight).

---

## TD-07 · Saying a meal (screen 07)

**Files:** new `components/capture/VoiceMealSheet.tsx`; use `lib/meal/useVoiceInput.ts` and `components/meal/VoiceInputButton.tsx` (read both).

**Layout:** bottom sheet from y = 240 over a dimmed Today. Row: a 10 protein-data dot (pulsing; static under reduced motion) + "Listening…" 16/700 + timer "0:06" on the right. The live transcript 24/32 700; words not yet final in `textTertiary`. A card of foods as they are parsed (name, amount, kcal), if the voice hook returns items while listening; otherwise show the foods only after "Done". A waveform (13 bars, 5 wide, ink) reacting to input level if the hook exposes it; otherwise animate gently. Buttons: secondary large "Cancel" (flex 1) and primary "Done · 336 kcal" (flex 2; "Done" alone until there is a total).

**Done →** log through `logDescriptionMeal` with the transcript, then the N-04 toast.

**Mic permission denied:** use `components/ui/VoicePermissionBanner.tsx`.

---

## TD-08 · Barcode (screen 08)

**Files:** `app/app/(add)/camera.tsx` (barcode mode), `app/app/(add)/product.tsx`, `components/product/*`.

**Layout:** top 400 is the camera with a 250 × 150 cut-out (everything else 35% black) and white corners. Chip at the bottom: "Hold steady, it scans by itself". No shutter button.

When found (product screen, or a sheet under the camera if you can keep it simple): `IconTile` carbs 52 + "Found · packaged drink" 13/500 + name 18/800. `SegmentedControl` of servings: the pack size first and selected ("1 bottle · 200 ml"), then "100 ml", then "Custom". Kcal 28/800 and the macro line. Primary "Log as snack" (slot from `mealTypeForTime`).

**Keep:** `ProductVerdictCard` and `ProductSwaps`, placed under the macros, restyled to cards with no red/green (verdict words in an ink pill if it needs attention).

---

## TD-09 · Product not found (screen 09)

**File:** `app/app/(add)/product.tsx` (find where it handles a missing product).

**Layout:** `ModalHeader` "Barcode". Card: grey tile `ScanBarcodeIcon` 52, "We don't know this product yet" 20/800, "Code 8901 2345 6789. Add it once and it will be found next time." Card with two rows, each with a grey 44 icon: "Snap the nutrition label" / "We read the numbers for you" → camera with `mode=label` and the barcode as a param; "Type what it is" / "e.g. \"chocolate protein bar\"" → manual entry. Bottom: secondary large "Scan again".

---

## TD-10 · Add by hand (screen 10)

**File:** `app/app/(add)/manual-meal.tsx`, `components/meal/QuickLogList.tsx`, `QuickFoodRow.tsx`, `RecipeList.tsx`, `RequestFoodModal.tsx`.

**Keep:** the `mode` param (`saved`, `nutrition`) and what each does, search, recipe list, request-food.

**Layout:** `ModalHeader` "Add to lunch" (slot from params or `mealTypeForTime`). Search field (radius 28, card shadow, `SearchIcon`, clear button). `SegmentedControl`: "All", "Mine", "Favourites", and "Numbers" (this replaces `mode=nutrition`: kcal and macro fields). Sections with overlines "YOURS" and "COMMON FOODS", each a card of rows: tile (mine only), name 16/600, "1 bowl · 290 kcal", and a 36 round toggle: grey "+" when not picked, ink check when picked. Picking does not log; it adds to a basket.

**Footer:** primary "Add 2 foods · 610 kcal" (disabled look until one is picked; still pressable and then says "Pick at least one food" in a toast).

**Empty search:** "No match for \"xyz\"." + `text` button "Describe it instead" (uses `logDescriptionMeal` with the query).

---

## TD-11 · A logged meal (screen 11)

**Files:** `app/app/(meal)/meal.tsx` with `mealId`, `components/meal/Meal.tsx`, `MealImage.tsx`, `MealMacros.tsx`, `MealSummaryCard.tsx`.

**Layout:** photo 240 high (if there is no photo, a slot-tint band 120 high with the slot icon 40). Back top-left, more (⋯) top-right, both 44 white 90%. Then "Dinner · Thursday, 7:45 PM" 13/500 and "750 kcal" 26/800. Three `MacroCard`s. Card of foods: name, amount, kcal, chevron → TD-14. Three secondary buttons in a row: "Fix" (`PencilIcon`) → TD-12, "Log again" (`RepeatIcon`) → log a copy now with toast + Undo, "Nutrients" (`ChartBarIcon`) → TD-13.

**More menu (`Popover`):** "Change time", "Move to another meal", "Save as usual meal", "Delete meal". Delete: no dialog. `deleteMeal(id)` returns what it removed; delete at once, go back, toast "Dinner deleted" with Undo, which calls `restoreMeal(deleted)` (both in `lib/db/repositories/mealRepository.ts`). Estimated meals (`meal.estimated`, filled in after a break) show "Estimated" 12/600 `textSecondary` next to the time.

---

## TD-12 · Fix a meal (screen 12)

**Files:** `app/app/(meal)/fix-meal.tsx` (uses `analyzeMeal` + `useVoiceInput`; keep both).

**Layout:** `ModalHeader` "Fix dinner". Lead 15/500 "Tell us what's different. We'll update the foods." Chips that add text to the box: "Bigger portion", "Smaller portion", "Made with ghee", "Wrong food", "Add something". A text card (min height 70, 16/500), with a mic button inside it. Tap "Preview changes" (secondary) to call `previewCorrection(mealId, text)` (`lib/meal/analyzeMeal.ts`); nothing is saved. It returns `{ result, diff }`, where `diff` comes from `correctionDiff` (`lib/meal/correctionDiff.ts`): show card of changed foods only, each with the old kcal struck through in `textSecondary` and the new kcal 16/800. Row "New total" with "750 → 915 kcal" 20/800.

Rows come from `diff.rows`: added foods show "new" instead of an old number, removed ones are struck through. The total uses `diff.totalBefore` and `diff.totalAfter`.

**Buttons:** primary "Update dinner" calls `applyCorrection(mealId, preview)` (nothing is saved before this), `text` "Keep it as it was" (goes back). Changing the text after a preview hides it until the user previews again.

---

## TD-13 · Meal nutrients (screen 13)

**Files:** `app/app/(meal)/mealNutrients.tsx`, `app/app/(mealItem)/mealItemNutrients.tsx` (same look), `components/meal/MealMicros.tsx`.

**Layout:** `ModalHeader` "Dinner nutrients". Card: "This meal" + "750 kcal" 26/800 on the left, "36% of your day" on the right. Then grouped sections with overlines:
- MAIN: Protein, Carbs, Fat, Fibre (each with its family dot and data-colour bar)
- WATCH: Sugar, Salt, Saturated fat (grey dot, grey bar)
- VITAMINS AND MINERALS: everything else available (grey)

Each row: dot + name 16/600, amount 15/800 tabular, percent of the daily target 13/500 (width 42, right aligned), and a 6-high bar on the next line. Use only nutrients the data has; hide rows with no value (do not show 0 for unknown).

---

## TD-14 · One food (screen 14)

**Files:** `app/app/(mealItem)/mealItem.tsx`, `components/mealItem/MealItem.tsx`, `ReportFoodModal.tsx`.

**Layout:** `ModalHeader` with the food name. `IconTile` 60 + "In dinner · from photo" 13/500 + "210 kcal" 24/800. Card: "Amount" + `Stepper`; `SegmentedControl` of units the food supports ("Cup", "Bowl", "Grams"; only show units that exist for this food); note "1 cup is about 160 g cooked rice" 13/500. Three tint `MacroCard`s without bars. Card rows: "Swap for brown rice" / "−20 kcal, +2 g fibre" (only if the data has a swap; otherwise hide), "All nutrients" / "Fibre, salt, vitamins" → mealItemNutrients. Primary "Save". `text` button "Remove from dinner" in `textSecondary`: removes at once, goes back, toast with Undo. Keep "Report this food" in the header's more menu.

---

## TD-15 · Calories (screen 15)

**File:** `app/app/(home)/calories.tsx` (uses `TrendStatisticsScreen` + `useMacroBuckets`).

**Layout:** `ModalHeader` "Calories". `SegmentedControl` "Week", "Month", "3 months". Card: "Average this week" 13/500, "1,980" 32/800 + "kcal · target 2,100". `BarWeek` with 7 bars (`chartBar` colour), today's bar in ink with its number above; a dashed target line. One sentence under the chart from a pure function `calorieWeekNote(days, target)` in `lib/progress/` with tests, e.g. "Wednesday was 210 over. The week is still on track." / "Under target 3 days running. Try to eat closer to 2,100." / "Right on target this week." Section "Today by meal": rows with slot tile, meal name, a grey bar (width relative to the biggest meal), kcal.

Never colour an over-target bar differently. Only "today" (or the selected bar) is ink.

---

## TD-16 · Protein (screen 16)

**File:** `app/app/(home)/protein.tsx`.

**Layout:** `ModalHeader` "Protein". Protein tint card: "Today" 13/700, "65 g" 36/800 + "of 110 g", an 8-high bar, and one sentence 14/600: "45 g to go. A bowl of curd and a paneer roll would do it." Build the suggestion from `lib/mealPlan/proteinGap` (read it) if it can give foods; otherwise use only the first sentence. Section "Top sources this week": rows with family tile, food name, "22 g a day". Card "This week" with a `BarWeek` (today in ink).

---

## TD-17 · Nutrients (screen 17)

**File:** `app/app/(home)/nutrients.tsx`, `components/nutrients/Nutrients.tsx`.

**Layout:** `ModalHeader` "Nutrients". `SegmentedControl` "Today", "7-day average". One card per nutrient: name 16/700 left, a status pill right, a 6-high bar, then "21 of 30 g" 13/500. Status words (pure function `nutrientStatus(value, target, kind)` with tests): for "get enough" nutrients: "Fine" / "A little low" / "Low this week"; for "limit" nutrients: "Fine" / "Close to limit" / "Over the limit". Pills that need attention: ink background, `onAccent` text. "Fine": `fill` background, `textSecondary` text. Bars: the family data colour for fibre, grey for others, ink when it needs attention.

---

## TD-18 · Coach (screen 18)

**File:** `app/app/(coach)/coach.tsx`, `lib/coach/useCoachChat` (keep `thread`, `pending`, `error`, `upgradeRequired`, `ask`, `retry`, `clear`; it also returns `undoClear`, `canUndoClear` and `followUps`).

**Layout:** `ModalHeader` "Coach" with a "Clear" text button on the right (calls `clear` at once, no dialog; toast "Chat cleared" with Undo, which calls `undoClear`). Messages bottom-aligned:
- User: right, max 80%, ink background, white 15/500, radius 22 22 6 22.
- Coach: left, max 92%, `surface` card, 15/22 500, radius 22 22 22 6. Render the text with `parseBold(text)` (`lib/coach/richText.ts`): bold runs at 800, the rest 500. The server bolds at most one key number or action.
- `followUps` (up to 3) as `Chip`s under the last reply; tapping one calls `ask` with its text.
- Pending: three dots in a coach bubble.
- Error: inline under the last message: "Couldn't get an answer. Try again." + `text` "Try again" (calls `retry`).
- `upgradeRequired`: card with "Coach is part of Ripe Pro" and a primary "See Pro" → `/app/(settings)/pro`.

Bottom: `CaptureBar` with placeholder "Ask anything", no camera button. Accepts `q` param (N-02).

**Empty thread:** three starter chips: "What should I eat tonight?", "Why am I not losing weight?", "Swap for my lunch?".

---

## TD-19 · Weekly report (screen 19)

**File:** `app/app/(home)/weekly-report.tsx`, `lib/progress/weeklyReport` (read it to see which fields exist).

**Layout:** `ModalHeader` "Week 3". Overline "15 TO 21 DECEMBER". A headline `Title size="question"` built from the data, e.g. "A steady week, down 0.4 kg" (write a pure `weeklyHeadline(report)` with tests: steady / up / down / not enough data → "Not enough logs this week"). Card with up to three facts, each `IconTile` 40 + bold line + meta: days on target (fiber, check), protein average (protein, heart), workouts (train, dumbbell). Protein tint card "ONE THING FOR THIS WEEK" from `weeklyOneThing(report, ctx)` (`lib/progress/weeklyInsight.ts`; null early in the week: hide the card): `title` 18/800, `body` 14/500, and when `action` is set a small primary with `action.label` plus chip "Not this week". The button calls `applyWeeklyAction(action.action)` (`lib/progress/applyWeeklyAction.ts`) and follows its answer: `remake_meal_plan` starts the meal plan generation with its usual progress state, `open_workout` goes to the Train tab (where TR-04 offers the 20-minute starter), `none` shows a toast "Done". Card "Target this week" + the number 18/800 + `targetChangeNote(profile.targetHistory, week, { goal, weightChangeKg })` 13/500; hide this card when it returns null.

---

## TD-20 · Progress (screen 20) · NEW ROUTE

**Files:** new `app/app/(home)/progress.tsx`. Reuse `HomeJourneyCard`, `HomeTrends`, `useWeighIns`, and `lib/body/goalPlan`.

Opened from: the weight mini card's long press, the You tab (YU-01 "Progress" row), and the "Weekly reports" row.

**Layout:** `ModalHeader` "Progress". Card: "Weight trend" + "77.0 kg" 32/800; on the right a fiber tint pill "−3.4 kg since 1 Dec" (no pill when the change is up; show the number in plain `textSecondary` instead). `LineChart` 110 high: the trend line (moving average, ink 2.5), raw weigh-ins as small grey dots, goal as a dashed line with "Goal 68 kg" at the end. Axis labels: start date, "Today".

Card "Your journey": "27% there · about 15 weeks to go" 13/500. The current character (height 120) left, the goal character (height 120, opacity 0.45) right, a progress bar between them with the start and goal weights under it.

Card rows: "Waist" / "86 → 83 cm" → `/app/(settings)/tape`; "Progress photos" / "4 photos · last 2 weeks ago" → NF-03; "Weekly reports" / "3 reports" → weekly-report. Primary "Log today's weight" → TD-21.

The trend line uses `trendWeightAt(weighIns, at)` (`lib/progress/trendWeight.ts`, a 7-day average) for each day. After the goal is reached (`profile.data.goalReachedAt`), replace the goal line with a band from `maintainBand(data.maintainAroundKg, trend)` (`shared/nutrition/maintainBand.ts`): a fiber tint strip between `low` and `high`, label "Your range · 67.0 to 69.0 kg", and the pill says "Within your range" when `status` is "within".

---

## TD-21 · Log weight (screen 21)

**Files:** `components/weight/LogWeightModal.tsx`, `WeightPicker.tsx`.

**Keep:** `{ visible, setVisible }` props and the save path.

**Layout:** bottom sheet. "Today's weight" 20/800 + date and time 13/500 on the right. Centre: − (52 round `fill`), the value 64/66 800 + "kg", + (52). Steps of 0.1. Pre-filled with the last weigh-in. Sentence under it: "−0.2 from yesterday. Daily ups and downs are normal; the trend is what counts." (change computed; when no previous weigh-in, show only the second sentence). Primary "Save". A decimal number pad (system `decimal-pad` keyboard) opens when the value is tapped.

After save: close and show toast "Weight saved · 77.0 kg" with Undo.

**Done when (phase):**
- [ ] All 21 screens match `2-today.png` in light and dark.
- [ ] Logging by photo, typing, voice, barcode and by hand each ends with the same toast and Undo.
- [ ] No red or green anywhere in these screens.

---

## As built: where the app differs, and why

- **Camera (TD-04):** Food, Barcode and Label modes are in. The Menu mode arrives with DT-07, its result screen.
- **Check the photo (TD-05):** the meal is saved as soon as it is read, so leaving the screen never loses it. The button confirms, and "Remove" takes it back.
- **Meal slot and time (TD-10, TD-11):** one menu entry, "Change meal or time", opens one sheet with a time stepper.
- **Add by hand (TD-10):** the "Describe" tab is gone, because describing lives in the capture bar. Foods counted in pieces start at whole pieces: 2 rotis, not 2.5. On a small phone the tabs and the meal slot hide while the keyboard is up.
- **One food (TD-14):** no "swap" row. Swaps belong to planned meals (FD-08).
- **Calories and Protein (TD-15, TD-16):** "Week" is the last 7 days, not the calendar week, so Monday is never empty. Days with nothing logged are left out of the average.
- **Coach (TD-18):** today's notes show on Today only. The starter questions come from the user's goal and time of day.
- **Weekly report (TD-19):** the streak tiles are gone. The screen ends on one thing to do.

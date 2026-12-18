# Phase 07: Deeper details

Reference image: `docs/ui/screens/6-deeper-details.png` (screens 01 to 15, each with design notes beside it). Mockup source with every string and note: `docs/ui/source/details.js`. **Read the notes next to each screen in the image.** They are the requirements.

These are the small things that make the app feel cared for. Some are new features. Those are marked **NEW FEATURE · needs owner OK**: do not start them until the owner says yes in writing, because they change product behaviour, not just looks.

**Rules for every new feature here:**
- All decisions (when to show, what numbers) go in pure functions in `lib/<feature>/` with a sibling `*.test.ts`. The component only renders.
- Each one has a "seen" flag in MMKV via a repository (`settingsRepository` or a new small one), so it shows once, not every launch.
- Never shame, never warn about food. Words like "bad", "cheat", "failed", "missed" are banned.

---

## DT-01 · See your future self (screen 01) · NEW FEATURE · needs owner OK

**Where:** a new route `app/app/(home)/future-self.tsx`, opened from the "Your journey" card in Progress (TD-20). Not on Today.

**Layout:** `ModalHeader` "You at your goal". A 400-high card with the character (height 330) and an ink pill top-left "72 kg · around February". A slider under it (track 4 high `#DCDCD8`, filled part ink, 24 white thumb with a soft shadow) from today's weight to the goal weight; labels "Today · 77 kg" and "Goal · 68 kg". Three small cards (height 96): "Now", "Feb", "April" with the character at each step (selected: 2px ink ring); tapping one moves the slider.

**Logic:** `futureSelfSteps(profile, plan)` in `lib/body/` returns the look band and date for each weight along the path, using the existing body-band thresholds (`assessBody`) and `weightOnDate` / plan time. Only real band images; never invent in-between pictures. Tests: lose, gain, keep (one step only), goal already reached.

**Accessibility:** the slider is `adjustable` with `accessibilityValue` "72 kg, around February"; the three cards are the non-drag alternative.

---

## DT-02 · A milestone that means something (screen 02) · NEW FEATURE · needs owner OK

**Where:** shown once, full screen, after a weigh-in that crosses a milestone.

**Milestones:** 5%, 10%, 15% of starting weight lost (for weight loss), and goal reached (that one is DT-14). `milestoneReached(startKg, previousTrendKg, newTrendKg)` in `lib/progress/milestones.ts` returns the milestone or null; it uses the trend weight, not a single weigh-in, so a lucky morning does not trigger it. Tests for each threshold, crossing back and forth (show once only), and gain goals (no milestones).

**Layout:** a 260 ring (track `fill`, progress ink, stroke 10) with the current character (height 280) in front. Overline "MILESTONE · 1 OF 4". `Title size="question"` "You've lost 5% of your body weight". Lead: "80.4 to 76.4 kg in 7 weeks." plus one condition-specific sentence when it applies (PCOS: "For PCOS, this is often when cycles start to settle and energy improves."; none: "This is when blood pressure and blood sugar often start to improve."). Put these sentences in a table in `lib/progress/milestones.ts`. Footer primary "Keep going", `text` "Share privately" (system share sheet with a plain image or text, no numbers unless the user turns them on). No confetti.

---

## DT-03 · A plateau, explained (screen 03) · NEW FEATURE · needs owner OK

**Where:** a card at the top of Progress (TD-20) while a plateau is detected. Also a one-line note on the Today weight mini card: "Steady for 12 days. Normal." (13/500).

**Logic:** `detectPlateau(weighIns, today)` in `lib/progress/plateau.ts`: true when the 7-day trend has moved less than 0.3 kg over the last 10 to 14 days while the goal is weight loss and the user has logged on most days. Returns `{ days, aroundKg }`. Tests: plateau, steady loss, gain, too few weigh-ins, cycle week (if cycle is on and in the late luteal phase, still report it but the note mentions the period).

**Layout:** card: overline "12 DAYS AT ABOUT 76.4 KG", 20/26 800 "This is normal, and it usually breaks on its own", a `LineChart` 100 high of raw weigh-ins with the trend, note "Water shifts of up to 1.5 kg can hide fat loss for 2 to 3 weeks, especially before your period." (last part only when cycle data says so). Card row: fiber tile `RulerIcon` "Waist" / "83 → 82 cm in the same 12 days" (only if there are waist entries in the window). Card "What would you like to do?" with two `Choice`s: "Keep going as I am" / "Recommended. Check again on Monday" (selected), "Eat 100 kcal less" / "2,100 → 2,000 a day". Picking the second asks nothing more: it lowers the target (respecting the safety floor), toast with Undo.

---

## DT-04 · Coming back after a break (screen 04) · NEW FEATURE · needs owner OK

**When:** app opened after 3 or more days with no logs (`daysSinceLastLog` in `lib/home/` with tests).

**Layout:** top padding 80. `CharacterAvatar` 72. `Title size="question"` "Good to see you again". Lead "You were away 5 days. Nothing is lost: your streak is paused at 12." Card "Fill in the days you missed?" with `Choice`s: "Mostly my usual meals" / "We'll add your usual day for each, editable" (selected); "Leave them empty" / "They won't count toward averages". Footer primary "Start today".

**Logic:** the streak rule must pause instead of reset for breaks the user returns from (check `lib/` streaks; this changes streak behaviour, so it is part of the owner decision). "Usual meals" fills each missed day with the most frequent meal per slot, marked as estimated. "Leave them empty" marks the days as excluded from averages (this needs a flag on the day; if there is none, this option is out of scope: show only the first option and "Start today").

---

## DT-05 · Pausing the plan (screen 05) · NEW FEATURE · needs owner OK

**Where:** a "Pause my plan" row in YU-01's Goal card menu, and from the coach.

**Layout:** `ModalHeader` "Pause my plan". `Title size="question"` "Take a break, keep your progress". Reason chips (single): "Unwell", "Travelling", "Festival", "Busy week", "Something else". Card "WHILE PAUSED": "Target" / "2,100 → 2,550 kcal, to recover" (maintenance), "Reminders" / "Off", "Streak" / "Frozen at 12 days", "Workouts" / "Skipped, no catch-up". "Restart on" + `SegmentedControl` "In 3 days", "Monday", "Pick a date" (max 4 weeks). Footer primary "Pause until Monday" (label follows the choice).

**Logic:** `pauseState` stored in the profile or settings repository: `{ reason, from, until }`. While paused: target = maintenance, reminders muted, streak frozen, plan days skipped. On `until`, resume on its own and show a small card on Today "Welcome back. Your plan is on again." Logging still works. "Travelling" also turns on `travelMode` if the user agrees (one chip under the card "Also use simpler meals"). Tests for every state change and the auto-resume date.

---

## DT-06 · Festival week (screen 06) · NEW FEATURE · needs owner OK

**Where:** a carbs tint card at the top of Food (FD-07) and Today, shown 5 days before a festival.

**Logic:** a small festival calendar in `shared/` or `lib/mealPlan/festivals.ts` (Diwali, Holi, Eid al-Fitr, Eid al-Adha, Christmas, Pongal, Onam, Durga Puja; dates per year as data, starting with 2027). Owner picks which festivals to include. `festivalBanking(target, festivalDays, daysBefore = 4)` spreads extra calories (100 less on the 4 days before, the saved amount added to festival days). Reuse the weekend banking code if it can take arbitrary days. Tests: banking totals stay equal, safety floor respected, festival on a Monday (fewer days before).

**Layout:** card: overline "DIWALI IS ON THURSDAY", 20/26 800 "We've made room for it", 14/20 500 "100 less on the 4 days before, so Thursday and Friday have 600 extra each. Your month stays on track." Buttons: small primary "Sounds good", chip "No thanks". Card "This week, per day" with `BarWeek` (festival days taller, ink). Section "Quick add": chips with festival sweets and kcal ("Kaju katli 46 each", "Gulab jamun 150 each", "Laddoo 185 each", "Namak para 130 a bowl"); tap logs one at once with toast + Undo.

---

## DT-07 · Reading a restaurant menu (screen 07) · NEW FEATURE · needs owner OK

**Where:** a third camera mode "Menu" next to Food and Label (`components/camera/CameraModeSwitch.tsx`).

**Needs a server route:** a new endpoint that takes a menu photo and the user's remaining kcal and protein, and returns picks with kcal ranges. Add the request/response types to `shared/api.ts` first, then `server/`, then `lib/api/client.ts` (layer order from AGENTS.md).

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

## DT-14 · Goal reached, what next (screen 14) · NEW FEATURE · needs owner OK

**When:** the trend weight reaches the goal weight (±0.3 kg) for the first time.

**Layout:** top padding 56. A 300-high fiber tint card with the goal character (height 280) and a white pill "68.0 kg · 17 weeks". `Title size="question"` "You made it. Now let's keep it." Card with three radio rows: "Keep this weight" / "2,450 kcal a day · stay within 67 to 69 kg" (selected), "Get stronger" / "Small surplus, 4 workouts a week", "Lose a little more" / "Set a new goal" (opens YU-03). Footer primary "Start maintenance".

**Logic:** maintenance target from the existing `computeNutritionTargets` with goal "keep"; a ±1 kg band stored on the profile, used by Progress to show "Within your range" instead of a goal line. Tests for the band and the trigger (only once).

---

## DT-15 · Camera access turned off (screen 15)

**File:** `app/app/(add)/camera.tsx` (permission denied branch).

**Layout:** `ModalHeader` "Snap a meal". A 72 `fill` square (radius 24) with `CameraIcon` 32 `textSecondary`. `Title size="question"` "Camera is off for Ripe". Lead "Ripe uses it only when you snap a plate or a barcode. Photos stay private." Secondary large "Open Ripe's camera setting" (`Linking.openSettings()`). Section "Log it another way": card rows with grey 44 icons: "Type it" / "\"2 rotis and dal\" is enough" (back + focus capture bar), "Say it" / "Handy while you cook" (TD-07), "Pick from gallery" / "Use a photo you took" (gallery picker, which needs no camera permission).

If the permission can still be asked (not permanently denied), the primary button is "Allow camera" and asks the system instead of opening settings.

---

**Done when (phase):** each task above is either shipped or listed in `docs/ui/roadmap/README.md` under "Waiting for owner" with the reason.

# Phase 04: Food and meal plans

Reference image: `docs/ui/screens/3-food.png` (screens 01 to 15). Mockup source with every string: `docs/ui/source/food.js`.

**Keep for every task in this phase:** `useMealPlan`, `usePlanDay`, `usePlanWizard`, `generateMealPlan`, `eatPlanMeal`, `batchPrep` / `batchPrepStore`, `shoppingList` / `shoppingChecked`, `travelMode`, `mealRecipes`, `cookModeCard`, `diningOutTips`, `usePlanDayNutrition`, `proteinGap`, `adaptation`, `importRecipeUrl` in `lib/api/client.ts`, every `testID` and analytics event. Use the meal slot colours from `lib/meal/mealSlotStyle.ts` (TD intro).

---

## FD-01 · Food, before a plan (screen 01)

**Files:** `app/app/(tabs)/diet.tsx`, `components/diet/DietEmpty.tsx`, `components/mealPlan/EmptyMealPlan.tsx`.

**Layout:** `Title size="screen"` "Food". A card (padding 20, gap 14): a row of four `IconTile` 44 (breakfast, lunch, snack, dinner colours), headline 22/28 800 "A week of meals that hit 2,100 kcal, from food you already like" (real target), lead "Takes a minute. You can swap any meal.", primary "Make my plan" → `/app/(mealPlan)/generate`. Section "Or just log what you eat". Card rows: fiber tile `RepeatIcon` "Your usual meals" / "Dal, rotis and curd · Poha · 4 more" (from `useFrequentFoods`; tap opens TD-10 on "Mine"); carbs tile `BookIcon` "Recipes you saved" / "2 recipes" (`useRecipes`; hide when 0). Then `CaptureBar` + tab bar.

---

## FD-02 to FD-05 · Plan setup, four screens (screens 02 to 05)

**Files:** `app/app/(mealPlan)/generate.tsx` (907 lines: split it into one file per screen under `components/mealPlan/setup/` while you work), `components/mealPlan/*Picker.tsx`, `planOptions.ts`, `lib/mealPlan/usePlanWizard`.

Today the wizard has 7 steps (diet, cuisine, allergies, leave-out, kitchen, time and cooking, budget) plus a summary. The redesign shows **4 screens**. Keep every field and every value the wizard saves; only regroup them. Keep the summary step if `usePlanWizard` needs it for editing, styled like FD-07's cards.

**Shared layout:** the onboarding header from OB-00 with 4 segments and "1 of 4" on the right. Title `Title size="question"`. Small labels between groups: 13/700 `textSecondary`. Footer primary "Continue" (last screen "Make my plan"). Pre-fill everything from the profile and onboarding answers.

**FD-02 · Meals (screen 02):** "How do you like to eat?" / "We plan around your day." Single-choice `Choice` cards: "3 meals" / "Breakfast, lunch and dinner"; "3 meals and a snack" / "Plus an evening snack"; "5 small meals" / "Two snacks between meals"; "Fasting" / "Sehri before dawn, iftar at sunset". Map to the existing meals-a-day values; "Fasting" turns on `ramzanMode`. Label "Breakfast around" + `SegmentedControl` "7 AM", "8 AM", "9 AM", "Skip". A time saves the breakfast reminder slot (`slotTimes.breakfast` in the notification settings). "Skip" saves `profile.data.skipBreakfast = true` (plans of 2 or 3 meals then start at lunch) and turns off the breakfast reminder; with 4 or 5 meals, "Skip" is hidden.

**FD-03 · Food (screen 03):** "What do you eat?" `SegmentedControl` "Veg", "Egg", "Non-veg", "Vegan" (diet). "Cuisine": multi chips. "Never give me": chips of selected dislikes (ink, with an × icon) plus "+ Add" (opens `FoodDislikePicker`); include allergies here as chips with the same look. "Eggs on" / "Meat on" (by diet): seven 40-wide day chips M T W T F S S (`MeatDaysPicker`). Hide this row for Veg and Vegan.

**FD-04 · Kitchen (screen 04):** "Your kitchen". "Cooking time on weekdays": `SegmentedControl` "15 min", "30 min", "45 min+". "You have": appliance chips (`AppliancePicker`). "Cooking for": card with "2 people" + `Stepper` (`household` value if it is there; else read `app/app/(settings)/household.tsx` to find it). "Already in your kitchen": pantry chips + "+ Add" (`PantryPicker`). Who cooks and leftovers from `CookingPicker` go here too, as two more labelled `SegmentedControl`s.

**FD-05 · Budget (screen 05):** "A food budget?" / "Optional. We'll favour cheaper protein when it matters." `SegmentedControl` "No limit", "Weekly budget" (shows an amount field when picked). Show a card of rows from the plan's `staplePrices`, e.g. "Milk" / "₹ 64 / L", with a pencil to edit, and a note "Typical prices near you. Change any that are off." Button "Make my plan".

---

## FD-06 · Making the plan (screen 06)

**Files:** the generating state in `generate.tsx` (or wherever it waits for `generateMealPlan`).

Same look as OB-16: ring 120, "Making your week", a card of 5 steps with done / spinner / waiting circles: "Matched 2,100 kcal a day", "Picked 28 meals you will like", "Lined up eggs on 4 days", "Building one shopping list", "Planning Sunday prep" (numbers from the inputs; drop the eggs line when not relevant). Under it 13/500 "About 20 seconds. You can leave this screen."

**Behaviour:** if the user leaves, keep generating. When done, if the app is in the background, send a local notification "Your week of meals is ready" that opens the Food tab. Check `lib/notifications/` for an existing helper; add one if needed (with a test for any pure part). On failure: "Couldn't make your plan. Your answers are saved." + primary "Try again".

---

## FD-07 · Food with a plan (screen 07)

**Files:** `app/app/(tabs)/diet.tsx`, `components/diet/DietPlanView.tsx`, `DietMealRow.tsx`, `DietPlanSkeleton.tsx`.

**Layout:**
1. Row: `Title size="screen"` "Food" + a 44 round `surface` button with `ChartBarIcon` → `/app/(mealPlan)/nutrition`.
2. Week strip: 7 day cells (short day 11/700 + date 17/800), selected cell ink with white text, today with a 4px dot under it if not selected.
3. Section header "Thursday · 2,090 kcal" 20/800 + "Protein 112 g" on the right.
4. Card of meals (`DietMealRow`): slot tile, meta "Breakfast · 320 kcal" 13/500, name 16/600 (one line, ellipsis). Right: eaten → ink check 18 and the name in `textSecondary`; not eaten → `ArrowLeftRightIcon` 18 swap button (opens FD-08). Tap the row → FD-09. Long press → "Log it" (`eatPlanMeal`).
5. Two cards side by side: fiber tile `ShoppingCartIcon` "Shopping list" / "14 items left" → FD-14; water tile `ClockIcon` "Prep tonight" / "Soak chana, 2 min" → FD-13 (show the next prep task from `batchPrep`; if none, "Sunday prep" / "1 h 10 min").
6. Keep `HomeRecentlyLogged` below if it is there today, titled "Eaten today".

**Keep:** travel mode banner if `travelMode` is on (restyle as a water tint card: "Travel mode on · simpler meals until Sunday" + "Turn off").

---

## FD-08 · Swap a meal (screen 08)

**Files:** `components/diet/MealSwapModal.tsx`.

**Layout:** bottom sheet from y = 170. Meta "Dinner · 610 kcal · 32 g protein", title 20/800 "Swap paneer bhurji for". Filter chips (single select, none on at first): "Quicker", "Cheaper", "More protein", "No cooking", sent as `preference` ("quicker", "cheaper", "more_protein", "no_cook") in the swap request. Card of options: tile, name 16/600, "590 kcal · 30 g protein" then the reason from `swapReason(alt, original, { preference, pantry })` (`lib/mealPlan/swapReason.ts`), e.g. "15 min · +8 g protein".

**One food instead of the whole meal:** each food row in FD-07's meal card and FD-09 has a swap icon that opens a small sheet "Swap brown rice for" with `suggestFoodSwaps({ food, mealTime, diet, allergies, avoid, mealFoods })` (`shared/plans/foodSwap.ts`, runs on the phone, no network). Each option: label 16/600, "180 g · 210 kcal" and its `why` ("+6 g protein", "More fibre", "Cheaper"). Tap: `replacePlanMeal(plan, ref, index, withSwappedFood(meal, foodIndex, option))`, toast "Swapped for Jowar Roti" with Undo. Tap = swap at once, close, toast "Dinner swapped" with Undo. At the bottom, a text field "Or type what you fancy" with a send button: sends it to the craving API (FD-11) for this slot.

---

## FD-09 · Recipe (screen 09)

**Files:** `app/app/(mealPlan)/recipe.tsx`, `lib/mealPlan/mealRecipes`, `cookModeCard`, `diningOutTips`.

**Layout:** photo 220 (or a slot tint band 120 with the icon) with back and a heart (save recipe) button. Title 26/32 800 "Paneer bhurji". Meta row: `ClockIcon` "20 min", "610 kcal", "32 g protein". Card "Servings" + `Stepper` (scales amounts; write `scaleAmount(text, factor)` in `lib/mealPlan/` with tests for "200 g", "1 medium", "½ cup", "1 1/2 tbsp", "a pinch" (unchanged)). Ingredient card: a 20 round check (taps toggle "have it"), name 15/600, amount 14/500; items not in the pantry get a small grey "Buy" pill. Steps list below if it is not in cook mode. Keep the dining-out tips as a card at the end, if present. Footer primary with `PlayIcon` "Start cooking" → FD-10.

---

## FD-10 · Cooking, step by step (screen 10)

**Files:** new `components/mealPlan/CookMode.tsx` (full screen), opened from `recipe.tsx`; logic already built: `parseStepTimer` / `formatTimer` (`lib/mealPlan/stepTimer.ts`), `useCookTimer` (`lib/mealPlan/useCookTimer.ts`), `expo-keep-awake` (installed).

**Layout:** `ModalHeader` "Step 3 of 6" with a list button (shows all steps in a sheet). A 6-segment progress bar. The step text 30/40 700, letter spacing -0.4. When a step contains a time ("3 minutes"), underline it and show a timer card: ring 64 / stroke 6, "1:57" 28/800 tabular, "Timer running", secondary "Pause" / "Resume". A tip line with `LightbulbIcon` 14 if the recipe has one. Footer: secondary "Back" (flex 1), primary "Next step" (flex 2); last step: "Done cooking" → asks nothing, logs the meal with toast + Undo.

**Behaviour:** call `useKeepAwake()` in `CookMode`. `parseStepTimer(step)` gives `{ seconds, start, end }` (underline `text.slice(start, end)`); `useCookTimer(seconds)` gives `{ status, remaining, progress, start, pause, reset }` and plays the success haptic when it ends. Show `formatTimer(remaining)`.

---

## FD-11 · Craving something (screen 11)

**File:** `app/app/(mealPlan)/craving.tsx`.

**Layout:** `ModalHeader` "Craving". Input "Butter chicken" with send. Result card: overline "FITS YOUR DINNER", name 20/800 "Lighter butter chicken", three tint cards (kcal grey, protein, fat), lead 14/500 with what changed ("Curd instead of cream, 1 tsp butter. Tastes close; 380 kcal less than a restaurant plate."). Buttons: small primary "Swap into dinner" (flex 1), secondary "See recipe". Card row: carbs tile `StarIcon` "Or have the real thing" / "720 kcal." + `note`, shown when the craving response has `recipe.usual`. Build the offer with `realThingOffer({ id, usualCalories, plannedCalories, day, base, floor, existing, pause })` (`lib/mealPlan/realThing.ts`); its `note` is the second line ("We'll trim tomorrow by 150."). Tapping the row: `addDayAdjustments(offer.trims, today)` (`lib/db/repositories/dayTargetRepository.ts`), toast "Room made for it" with Undo (`removeDayAdjustments(id)`). Section "Have a recipe already?" with a row: grey tile `Share2Icon` "Paste a link or caption" / "From Instagram, YouTube or a blog" → FD-12.

---

## FD-12 · Import a recipe (screen 12)

**Files:** new `app/app/(mealPlan)/import.tsx`, using `importRecipeUrl` from `lib/api/client.ts`.

**Layout:** `ModalHeader` "Import recipe". A card with the link (ellipsis) and a check when read. Reads the clipboard on open if it holds a URL (ask nothing; just prefill, never auto-submit). "FOUND" overline, title "Punjabi rajma, 4 servings". Lead "Check the amounts; captions are often vague." Ingredient card: name, amount; vague amounts get an ink pill with the guess ("2 tbsp?") that the user taps to confirm or edit. Row "Per serving" + "560 kcal · 19 g protein" 18/800. Footer primary "Save recipe".

**Errors:** "Couldn't read that link. Paste the caption text instead." with a multiline field (if the API accepts text; otherwise just the message and "Try another link").

---

## FD-13 · Prep ahead (screen 13)

**File:** `app/app/(mealPlan)/prep.tsx` (`batchPrep`, `batchPrepStore`, `ProUpgradeBanner`).

**Layout:** `ModalHeader` "Sunday prep". Card: "Total" + "1 h 10 min" 26/800; right "Saves about **3 hours** this week" (only if computed). A vertical timeline: each task a status circle (done ink check, current spinner-free ink ring, later grey ring) joined by a 2px `#DCDCD8` line; text "0:05 · 15 min" 13/500 then the task 15/600 (done tasks in `textSecondary`). Tap toggles done (`batchPrepStore`). Pro banner restyled as a plain card with ink button, no gradient.

---

## FD-14 · Shopping list (screen 14)

**File:** `app/app/(mealPlan)/shopping.tsx` (`shoppingList`, `shoppingChecked`).

**Layout:** `ModalHeader` "Shopping list" with a share button (system share sheet with the list as text; write `shoppingListText(list)` in `lib/mealPlan/` with a test). Meta row: "15 to 21 Dec · 2 people" and "14 of 22 left". Sections by aisle with overlines (VEGETABLES, PROTEIN, GRAINS AND BREADS, …), each a card of rows: a 22 check circle, name 15/600, amount 14/500. Checked items move to one card at the bottom, struck through in `textTertiary`. Row height 52; the whole row toggles.

---

## FD-15 · Plan nutrition (screen 15)

**File:** `app/app/(mealPlan)/nutrition.tsx` (`usePlanDayNutrition`, `proteinGap`, `adaptation`).

**Layout:** `ModalHeader` "This week's plan". Card "Planned per day" with `BarWeek` (Saturday or today in ink) and a sentence 13/19: "150 less on weekdays so Saturday can have 750 more, for your dinner out. Weekly total stays the same." (only when weekend banking is on; build it with a pure `bankingNote(days)` + test). Three tint cards "Protein a day" etc. Card rows: "Weekend banking" / "On · Saturday" + `Switch`; "Fibre" / "29 g a day · good"; "Cost" / "About ₹ 2,450 for the week" (hide if no cost data).

**Done when (phase):**
- [ ] A new user can go from FD-01 to a plan in four screens, with every old wizard answer still saved.
- [ ] Swap, cook mode, shopping and prep all work offline with the plan already loaded.

## As built: where this differs

- **FD-01, 06:** meal rows keep a visible tick circle; nobody finds a long press. The swap sheet has a field for the user's own dish; sending it opens Craving for that meal, which asks at once. A dish for a planned meal has no calorie field: the server writes the recipe and works out its calories, at a normal serving.
- **FD-02 to 05:** budget is Low cost, Balanced or Flexible plus the user's own monthly amount. One region. "Cooking for" links to the household screen. "Save room for Saturday" is on the Meals step and on FD-15.
- **FD-07, 09:** swapping one food is on the recipe only. The recipe has a band in the slot's colour, no photo. "Ate it" stays beside "Start cooking".
- **FD-08:** swaps over 400 g are not offered.
- **FD-11:** keeps a calorie and a spending limit. Opened without a meal, the main button is "Save recipe".
- **FD-12:** a copied link is filled in on open, never sent by itself. On iOS the phone may ask first. The server doesn't say which amounts it guessed, so there is one line asking to check them instead of "2 tbsp?" pills.
- **FD-13:** tonight's soaking comes first, then the Sunday session, then the other evenings. No "saves 3 hours": nothing works it out.
- **FD-15:** cost is per month, as the plan stores it. "Vitamins and minerals" opens today's nutrients one by one (`?view=nutrients`).

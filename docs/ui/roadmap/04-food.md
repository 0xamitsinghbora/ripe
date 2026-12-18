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

**FD-02 · Meals (screen 02):** "How do you like to eat?" / "We plan around your day." Single-choice `Choice` cards: "3 meals" / "Breakfast, lunch and dinner"; "3 meals and a snack" / "Plus an evening snack"; "5 small meals" / "Two snacks between meals"; "Fasting" / "Sehri before dawn, iftar at sunset". Map to the existing meals-a-day values; show "Fasting" only if the plan supports it (search `planOptions.ts`), else hide it. Label "Breakfast around" + `SegmentedControl` "7 AM", "8 AM", "9 AM", "Skip" (only if the wizard has a breakfast time; otherwise leave this out).

**FD-03 · Food (screen 03):** "What do you eat?" `SegmentedControl` "Veg", "Egg", "Non-veg", "Vegan" (diet). "Cuisine": multi chips. "Never give me": chips of selected dislikes (ink, with an × icon) plus "+ Add" (opens `FoodDislikePicker`); include allergies here as chips with the same look. "Eggs on" / "Meat on" (by diet): seven 40-wide day chips M T W T F S S (`MeatDaysPicker`). Hide this row for Veg and Vegan.

**FD-04 · Kitchen (screen 04):** "Your kitchen". "Cooking time on weekdays": `SegmentedControl` "15 min", "30 min", "45 min+". "You have": appliance chips (`AppliancePicker`). "Cooking for": card with "2 people" + `Stepper` (`household` value if it is there; else read `app/app/(settings)/household.tsx` to find it). "Already in your kitchen": pantry chips + "+ Add" (`PantryPicker`). Who cooks and leftovers from `CookingPicker` go here too, as two more labelled `SegmentedControl`s.

**FD-05 · Budget (screen 05):** "A food budget?" / "Optional. We'll favour cheaper protein when it matters." `SegmentedControl` "No limit", "Weekly budget" (shows an amount field when picked). If the wizard has local prices, show a card of rows "Milk" / "₹ 64 / L" with a pencil to edit, and a note "Typical prices near you. Change any that are off." If it has no prices, leave the card out. Button "Make my plan".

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

**Layout:** bottom sheet from y = 170. Meta "Dinner · 610 kcal · 32 g protein", title 20/800 "Swap paneer bhurji for". Filter chips (single select, first on): "Quicker", "Cheaper", "More protein", "No cooking" (only filters the API supports; hide others). Card of options: tile, name 16/600, "590 kcal · 30 g protein · 15 min" (third part is the reason: time, "Uses soaked chana", etc., if the API gives it). Tap = swap at once, close, toast "Dinner swapped" with Undo. At the bottom, a text field "Or type what you fancy" with a send button: sends it to the craving API (FD-11) for this slot.

---

## FD-09 · Recipe (screen 09)

**Files:** `app/app/(mealPlan)/recipe.tsx`, `lib/mealPlan/mealRecipes`, `cookModeCard`, `diningOutTips`.

**Layout:** photo 220 (or a slot tint band 120 with the icon) with back and a heart (save recipe) button. Title 26/32 800 "Paneer bhurji". Meta row: `ClockIcon` "20 min", "610 kcal", "32 g protein". Card "Servings" + `Stepper` (scales amounts; write `scaleAmount(text, factor)` in `lib/mealPlan/` with tests for "200 g", "1 medium", "½ cup", "1 1/2 tbsp", "a pinch" (unchanged)). Ingredient card: a 20 round check (taps toggle "have it"), name 15/600, amount 14/500; items not in the pantry get a small grey "Buy" pill. Steps list below if it is not in cook mode. Keep the dining-out tips as a card at the end, if present. Footer primary with `PlayIcon` "Start cooking" → FD-10.

---

## FD-10 · Cooking, step by step (screen 10)

**Files:** the cook mode in `recipe.tsx` / `cookModeCard` (read it); new `components/mealPlan/CookMode.tsx` if there is no full-screen mode.

**Layout:** `ModalHeader` "Step 3 of 6" with a list button (shows all steps in a sheet). A 6-segment progress bar. The step text 30/40 700, letter spacing -0.4. When a step contains a time ("3 minutes"), underline it and show a timer card: ring 64 / stroke 6, "1:57" 28/800 tabular, "Timer running", secondary "Pause" / "Resume". A tip line with `LightbulbIcon` 14 if the recipe has one. Footer: secondary "Back" (flex 1), primary "Next step" (flex 2); last step: "Done cooking" → asks nothing, logs the meal with toast + Undo.

**Behaviour:** keep the screen awake (`expo-keep-awake`; check `package.json` first and state the reason in the commit if you add it). Extract durations with `parseStepTimer(text)` in `lib/mealPlan/` with tests ("3 minutes", "1-2 min", "30 sec", "an hour", none). Timer finishing: haptic + sound if the app already has one; otherwise haptic only.

---

## FD-11 · Craving something (screen 11)

**File:** `app/app/(mealPlan)/craving.tsx`.

**Layout:** `ModalHeader` "Craving". Input "Butter chicken" with send. Result card: overline "FITS YOUR DINNER", name 20/800 "Lighter butter chicken", three tint cards (kcal grey, protein, fat), lead 14/500 with what changed ("Curd instead of cream, 1 tsp butter. Tastes close; 380 kcal less than a restaurant plate."). Buttons: small primary "Swap into dinner" (flex 1), secondary "See recipe". Card row: carbs tile `StarIcon` "Or have the real thing" / "720 kcal. We'll trim tomorrow by 150." (only if the API returns the real dish; trimming uses the existing adaptation logic, so only promise it if it exists). Section "Have a recipe already?" with a row: grey tile `Share2Icon` "Paste a link or caption" / "From Instagram, YouTube or a blog" → FD-12.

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

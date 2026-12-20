# Phase 06: You and settings

Reference image: `docs/ui/screens/5-you.png` (screens 01 to 14). Mockup source with every string: `docs/ui/source/you.js`.

**Keep for every task in this phase:** `useProfile`, every settings store (`settingsRepository`, `profileRepository`), `ThemeContext`, `lib/health/healthConnect`, `lib/body/cycle` + `cycleStore`, `lib/notifications/planner`, `PaywallScreen` and its purchase logic, `deleteAccount` in `lib/api/client.ts`, `lib/sync/*`, `lib/auth/*`, every `testID`.

**Shared row pattern (`ListRow` / `PressableRow`):** min height 56, padding 14 / 16, title 16/600, subtitle 13/500 `textSecondary`, right side either a value 15/500 `textSecondary` + chevron (a "value row") or a `Switch`. Rows in one `Surface` are split by a 1px `fill` line inset 16 from the left. Every setting row shows its current value; never a bare chevron for a setting.

---

## YU-01 · You (screen 01)

**Files:** `app/app/(tabs)/profile.tsx`, `components/profile/ProfileHeader.tsx`, `ProfileBodySummary.tsx`, `ProfilePlanSection.tsx`, `ProfilePreferencesSection.tsx`, `ProfileDataSection.tsx`, `ProfileAccountSection.tsx`.

**Layout (gap 12):**
1. Header row: `CharacterAvatar` 56 (current look, from F-13) + `Title size="screen"` "You" + 13/500 "Losing 0.5 kg a week · day 18" (goal, pace and days since start; write `profileSubtitle(profile, today)` in `lib/profile/` with tests for lose, gain, keep). Never show the user's name or initial.
2. Card "Daily targets" 15/800 with a text link "Change" → YU-02. Four columns: value 18/800 ("2,100", "110 g", "240 g", "70 g") and label 12/600 (kcal in `textSecondary`; protein/carbs/fat in their family ink with a 7 dot).
3. Card: "Goal" / "68 kg by April · steady pace" → YU-03; "Body" / "77.0 kg · waist 83 cm" → YU-04; "Progress" / "−3.4 kg since 1 Dec" → TD-20.
4. Card of value rows: "Reminders" / "3 on" → YU-08; "Health Connect" / "Connected" (iOS: "Apple Health") → YU-06; "Family" / "4 people" → NF-01; "Units" / "kg · cm" → YU-09; "Appearance" / "Match phone" → YU-10; "Cycle" / "Day 24" → YU-05 (only shown for female profiles that turned it on, or as "Off" otherwise).
5. Card: carbs tile `StarIcon` "Ripe Pro" / "Batch prep, unlimited photo logs" → YU-11 (when subscribed: "Ripe Pro" / "Active until 3 Mar 2027"); "Account, data and help" → YU-12.
6. `CaptureBar` + tab bar.

`ProUpgradeBanner` is removed from this tab (the row replaces it). Keep the component.

---

## YU-02 · Daily targets (screen 02)

**File:** `app/app/(settings)/generateMacroTargets.tsx` (or the screen "Change" opens today; check `ProfilePlanSection`).

**Keep:** `computeNutritionTargets`, plan steps and any recompute logic.

**Layout:** `ModalHeader` "Daily targets". Card: "Calories" + "2,100" 30/800 on the left, a `Stepper` (step 50) on the right. Card of three rows: dot + name, the reason 13/500 ("1.4 g per kg of your weight", "What is left after protein and fat", "30% of calories"), the value 16/800, and a compact − / + pair (protein step 5 g, carbs 10 g, fat 5 g). When protein or fat changes, carbs rebalance to keep calories (pure function `rebalanceMacros(targets, changed)` in `lib/nutrition/` with tests). Card with switches: "Adjust every Monday" / "From your weight trend"; "Weekend banking" / "Eat 150 less on weekdays, more on Saturday". Grey note card (fill, no shadow): "Your body uses about **2,600** kcal a day. 2,100 loses about 0.5 kg a week. We won't go below 1,600 for you." (real numbers; the floor comes from the existing safety logic). `text` "Reset to suggested" (resets at once, toast with Undo).

Do not allow calories under the safety floor: the − button stops there and says why in a toast "1,600 is the lowest we suggest for you."

---

## YU-03 · Change your goal (screen 03)

**Files:** reuse `OnboardingTwinGoal` logic (`lib/body/goalPlan`); new `app/app/(settings)/goal.tsx` if there is no goal screen.

**Layout:** `ModalHeader` "Change goal". Three character cards (height 176, character 140): "Lose weight", "Build muscle", "Keep weight" (selected: 2px ink ring, label 800 ink). "Pace" + `SegmentedControl` "Gentle", "Steady", "Faster". Card "WHAT CHANGES": rows "Daily calories" "2,100 → 1,850", "Protein" "110 g → 120 g", "Reach 68 kg" "April → March" (old value struck through in `textSecondary`, new 800). Under it, only when "Faster" is picked: "Faster is harder to stick with. Most people do best on Steady." Footer primary "Use 1,850 a day" (saves). Nothing saves before that.

---

## YU-04 · Measurements (screen 04)

**Files:** `app/app/(settings)/tape.tsx` (`TapeFields`, `estimateMeasurements`).

**Layout:** `ModalHeader` "Measurements". Card: "Waist", "83 cm" 30/800, fiber tint pill "−3 cm since 1 Dec" (no pill if up or no change), `LineChart` 90 high. Card of other measures: name, change 14/500 (`−1`, `+0.5`, `0`), value 16/800 (width 64, right). Tip card: `RulerIcon` 22 + "Measure in the morning, same spot each time. Every 2 weeks is enough." Footer primary "Add measurements" (opens the existing fields as a sheet).

Values that were estimated (`estimateMeasurements`) show "est." after the value in `textTertiary`.

---

## YU-05 · Cycle (screen 05)

**Files:** `app/app/(settings)/cycle.tsx`, `lib/body/cycle`, `cycleStore`.

**Layout:** `ModalHeader` "Cycle". Card: "Day 24 of about 29" 13/500, "Period likely in 5 days" 22/800. A strip of 29 bars (gap 2, height 14, radius 3): period days protein data colour, today ink and 22 high, others `#E2E2DE` (dark `#3A3A40`). Note: "Water weight often rises 1 to 2 kg this week. It is not fat; it goes in a few days." (only in the late luteal phase; write the phase text in `cycle` helpers with tests). Card: switches "Hide weight jumps this week" / "Shows the trend only", a plain row (no switch) "Lighter workouts on period days" / "Train offers a lighter session on your first 3 days" (the offer itself is in TR-04), value row "Log period" / "Last: 25 Nov". Footer note with `LockIcon` 18: "Stored only on this phone unless you turn on sync." (check `lib/sync/syncPayload.ts`; if cycle data is synced, change the sentence to match).

---

## YU-06 · Health Connect (screen 06)

**File:** `app/app/(settings)/health.tsx`, `lib/health/healthConnect`.

**Layout:** `ModalHeader` "Health Connect" (iOS "Apple Health"). Card: fiber tile check 44 + "Connected" 16/700 + "Last synced 4 minutes ago". When not connected: grey tile + "Not connected" + primary "Connect". Overline "RIPE READS", card of switches: "Steps" / "To adjust your calories on active days", "Workouts" / "So gym sessions log themselves", "Weight" / "From your smart scale", "Sleep" / "To go easier after a bad night". Overline "RIPE WRITES": "Meals and nutrition" / "So other apps can see them". Only show the data types the code actually reads or writes; each switch maps to its permission.

---

## YU-07 · Household (screen 07)

**File:** `app/app/(settings)/household.tsx`.

**Layout:** `ModalHeader` "Household". Card of people: a 40 round tint circle (each person a different family: you = train, then water, fiber, carbs, protein) with the first letter of the label you give them ("You", "Partner"); name 16/600; "2,100 kcal · egg"; chevron. Secondary large `PlusIcon` "Add someone". Card: switches "Kids eat with us" / "2 children, smaller portions", "Same dinner for everyone" / "Portions differ, the dish doesn't" (only those that exist). Note: "Only your own meals count toward your targets."

If the household model today is just a number of people, show one row "Cooking for" + `Stepper` and the note; do not build per-person profiles in this task.

---

## YU-08 · Reminders (screen 08)

**File:** `app/app/(settings)/notifications.tsx`, `lib/notifications/planner`.

**Layout:** `ModalHeader` "Reminders". Card of switches, each subtitle says when it fires: "Meals" / "At your usual times, if not logged"; "Water" / "2 PM and 5 PM"; "Workout" / "30 min before, on plan days"; "Weekly report" / "Monday, 9 AM"; "Streak saver" / "9 PM, if nothing logged". Card of value rows: "Quiet hours" / "10 PM to 7 AM"; "Most per day" / "3". Note: "Reminders stop on their own if you ignore one kind for a week." "Most per day" is a `Stepper` from 1 to 5 (`maxPerDay` in the notification settings). Kinds stopped for being ignored are listed under the card as "Paused because you didn't open them: Water" with a `text` "Turn back on" (`unmuteNotificationKind(kind)` in `lib/notifications/notifications.ts`).

If the OS permission is off: a card at the top "Notifications are off for Ripe" + secondary "Open settings".

---

## YU-09 · Units (screen 09)

**File:** `app/app/(settings)/units.tsx`, `lib/units/*`.

**Layout:** `ModalHeader` "Units". For each group: name 16/700 left and a live example 13/500 right, then a `SegmentedControl`: one "Measurements" switch "Metric" / "Imperial" (the existing single setting; owner decision: no stone, no kJ) with live examples "77.0 kg · 172 cm · 250 ml"; and "Week starts on" "Monday" / "Sunday". The examples use the real formatters (`formatWeight` etc.).

---

## YU-10 · Appearance (screen 10)

**File:** `app/app/(settings)/theme.tsx`, `ThemeContext`.

**Layout:** `ModalHeader` "Appearance". Three cards (height 170, radius 20) drawn as tiny screens: Light (bg `#F6F6F3`, white blocks), Dark (bg `#111113`, `#1B1B1F` blocks), Match phone (split half and half). Under each, the name 14/600 and a 24 radio. Selected card: 2px ink ring. Card: "Larger text" / "Follows your phone setting" + value "Phone"; "Haptics" / "A light tap when you log" + `Switch` (`getHapticsEnabled` / `setHapticsEnabled` in `lib/db/repositories/settingsRepository.ts`). Reduced motion follows the phone setting; there is no row for it.

---

## YU-11 · Ripe Pro (screen 11)

**Files:** `app/app/(settings)/pro.tsx`, `PaywallScreen`.

**Keep:** product IDs, prices from the store (never hard-code ₹ amounts; the mockup numbers are examples), purchase and restore logic.

**Layout:** `ModalHeader` "Ripe Pro" (close). `Title size="question"` "Spend less time planning, more time eating well". Card of features (tile + name + detail): water `ClockIcon` "Sunday batch prep" / "One hour of prep covers your week"; protein `CameraIcon` "Unlimited photo logs" / "Free plan includes 3 a day" (real limit); carbs `BookIcon` "Import any recipe" / "From reels, videos and blogs"; train `UsersIcon` "Plans for the whole family" / "Up to 5 people". Only list features that are really Pro. Two plan cards: Yearly (price, "₹ 167 a month" computed, ink pill "Save 44%" computed) selected by default; Monthly ("Cancel any time"). Footer: primary "Try free for 7 days" (or "Subscribe" when there is no trial), and 13/500 centred "We'll remind you 2 days before it ends. Cancel in one tap." only if the app sends that reminder. A `text` "Restore purchases" under it.

No countdowns, no pre-ticked extras, no fake discounts.

---

## YU-12 · Account, data and help (screen 12)

**Files:** `ProfileAccountSection.tsx`, `ProfileDataSection.tsx`, `app/app/(settings)/about.tsx`; new `app/app/(settings)/account.tsx` that gathers these rows.

**Layout:** `ModalHeader` "Account, data and help". Card: grey 44 icon `GlobeIcon` + "Signed in with Google" / "Synced 4 minutes ago" (when signed out: "Not signed in" / "Sign in to sync" → `openAuthSheet`). Card of rows: "Privacy" / "What we store and why" (opens the privacy URL); "Help and feedback" / "Usually answered within a day"; "About Ripe" / "Version 2.4.0" (from `expo-application` or the config the app already uses). Card: "Sign out". Card: "Delete account" in deep rose `#76363D` (dark: protein ink) / "Removes all your data for good" → YU-13.

**No export (owner decision):** Ripe has no data export and none is planned. Do not add one.

---

## YU-13 · Delete account (screen 13)

**File:** `ProfileAccountSection.tsx` (`handleDeleteAccount`, the `AlertDialog` "Delete account?"). Replace the dialog with a full screen.

**Layout:** `ModalHeader` "Delete account". `Title size="question"` "Delete your account and all your data?" Card listing what goes, each with an × icon in deep rose: "142 logged meals", "38 weigh-ins", "27 workouts and your plans" (real counts from the hooks), and one line with an info icon in `textSecondary`: "Your Ripe Pro subscription is not cancelled here" (only when subscribed). Lead "This can't be undone." Also list "Your progress photos on this phone" when there are any (they are deleted too), and "You'll leave your family" when in one. Label "Type DELETE to confirm" 13/700 and an input (16/700, letter spacing 1, `autoCapitalize="characters"`). Footer: deep rose button "Delete account" that stays in the disabled look until the input is exactly "DELETE" (this is the one place a disabled button is right: its label states the requirement); `text` "Keep my account".

While deleting: the button shows "Deleting account…" and a spinner. On error: "Couldn't delete your account. Check your connection and try again." and nothing is removed locally.

---

## YU-14 · Offline (screen 14)

**Files:** `components/ui/ErrorBanner.tsx` or a new `components/ui/OfflineNote.tsx`; network status from whatever `lib/api/errors.ts` / `lib/sync/autoSync.ts` use (read them; do not add a new package if one is already there).

**Layout:** under the Today header, a grey card (fill, no shadow, padding 10 / 14): `CloudOffIcon` 18 + "Offline. Saved on this phone, syncs later." 13/500. Meals logged offline show "Dinner · waiting to sync" as their meta. A note card when a photo was taken offline: `CameraIcon` + "Photos are read when you are back online. Typed meals work now."

**Behaviour:** nothing is blocked offline. Typed meals are queued by `logDescriptionMeal` itself: offline it returns the meal id with the meal in "pending" status, and `isQueuedTextMeal(id)` (`lib/db/repositories/textMealQueueRepository.ts`) is true; show the toast "Saved. We'll count it when you're back online." (already in `DescribeMealSheet`). The queue retries on its own (`startTextMealQueue`). A pending typed meal's meta reads "Dinner · waiting for connection".

**Done when (phase):**
- [ ] Every setting row shows its current value.
- [ ] Delete account works end to end on a test account and signs out.
- [ ] No ₹ price or plan limit is hard-coded.

---

## As built: where this differs

- **YU-02:** the switch reads "Adjust automatically", because changes come when the weight trend calls for one, not every Monday. "Reset to suggested" shows only after a change by hand.
- **YU-03:** body shapes inside a goal ("Slim", "Very lean") are chips under the three pictures. "Something else changed" opens the old full form.
- **YU-04:** the starting values and the "since" pill come from the first tape reading. Estimates say "est.".
- **YU-05:** the cycle log is never synced, so the note says "Never backed up or sent".
- **YU-06:** only the data Ripe really reads or writes is listed.
- **YU-07:** people are edited in a sheet, and "Share my kitchen code" lives here too.
- **YU-08:** meal times, prep time, quiet hours and tone open as sheets.
- **YU-11:** limits and prices come from the catalogue and the store. Sync is free, so it is no longer sold as a Pro feature.
- **YU-12:** "Help", "Privacy Policy" and "Terms of Use" open inside the app, from the same text the server shows at `/help`, `/privacy` and `/terms`. "Back up now", "Restore my backup" and "Sign out other devices" moved here.
- **YU-13:** the phone is wiped only after the server confirms the account is gone.
- **YU-14:** photos wait in the same queue as typed meals and are read on their own when the connection returns.
- Sheets now make room for the keyboard themselves (`ModalSheet`), so no sheet adds its own spacer.

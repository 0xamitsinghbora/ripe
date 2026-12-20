# Phase 02: Onboarding

Reference image: `docs/ui/screens/1-onboarding.png`. Screen numbers below match the badges in that image.

**How onboarding is built today:** `app/onboarding/index.tsx` renders `components/onboarding/Onboarding.tsx`. The steps are the `steps` array there: `OnboardingWelcome`, then `planSteps` from `components/onboarding/planSteps.tsx`, then `revealStep`. Each step file lives in `components/onboarding/steps/`. Answers live in `context/OnboardingContext.tsx`. The bottom button, skipping and auto-advance are handled by `Onboarding.tsx`, `OnboardingAdvance.tsx` (`useAdvanceAfterPick`) and the `completed` / `skip` / `hideNext` / `nextLabel` fields of each step.

**Keep for every task in this phase:** the step order and keys, every `completed` and `skip` rule, `OnboardingContext` fields, `trackEvent` calls, `useAdvanceAfterPick`, and every `testID`. You are restyling steps, not changing what they ask or save.

**Shared rules for every step:**
- Title uses `Title size="question"` (28/34, 800). Description 15/22 `textSecondary`, max 2 lines.
- Options use the `Choice` component from F-08.
- A single-choice step advances when tapped (it already has `hideNext: true` or uses `useAdvanceAfterPick`). Do not add a button to those.
- The likely answer is pre-selected only where the task says so.
- Bottom area: primary `Button` 52 high, inset 20 from the sides, bottom padding = safe area + 12. Optional `text` button above it ("Skip for now") or below it ("Adjust the pace").

---

## OB-00 · Step layout: progress bar and header

**Files:** `components/onboarding/OnboardingStepLayout.tsx`, `components/onboarding/OnboardingSectionLayout.tsx`, `components/onboarding/OnboardingStep.tsx`, `lib/onboarding/stepProgress.ts` (read only).

**Layout:** top padding = safe area + 14. One row: back chevron (22, stroke 2.2, 44 hit area, hidden on the first step), then a segmented progress bar filling the width, then the section name 13/500 `textSecondary`.

Progress bar: one segment per section, gap 4, height 4, radius 2. Done and current segments are ink; later ones `#DCDCD8` (dark `#3A3A40`). Sections, in order: "About you" (sex to waist), "Your week" (activity, daily movement), "Training" (push-ups, injuries), "Goal" (look, goal). Map each step key to a section in a small pure function `sectionForStep(key)` in `lib/onboarding/` with a test. Keep `stepProgress` for analytics if it is used there.

Below the header: 26 gap, then the title, 8 gap, then the description, 16 gap, then the step content.

Remove the editorial highlight pill from `OnboardingStep` (titles are plain now).

**Done when:**
- [ ] Every step shows the 4-segment bar with the right section label.
- [ ] Back works on every step except the first.

---

## OB-01 · Welcome (screen 01)

**File:** `components/onboarding/steps/basics/OnboardingWelcome.tsx`. `WelcomeLivePreview.tsx` is no longer shown; keep the file until nothing imports it, then delete it.

**Layout:** top padding 96. A 64 ink square (radius 20) with a white `LeafIcon` 30. 22 gap. Title 38/44, 800, letter spacing -1: "Eat well and train well, without counting all day." 22 gap. Three rows, gap 16, each: `IconTile` 44 + name 16/700 + meta 13/500:
- protein / `CameraIcon`: "Snap a plate, type it or say it" / "Logged in seconds"
- carbs / `CalendarIcon`: "A meal plan that fits your day" / "Indian food, your cooking time"
- train / `DumbbellIcon`: "Workouts built for you" / "At home or in the gym"

**Bottom:** primary "Get started" (change the step's `nextLabel` from "Let's start"), then a `text` button "I already have an account" which calls the existing `openAuthSheet`.

---

## OB-02 · Sex (screen 02)

**File:** `components/onboarding/steps/basics/OnboardingSex.tsx`. It uses `Select` with Mars/Venus icons today.

**Layout:** title "What sex should we use for your plan?", description "It changes how many calories your body uses." Two cards side by side (gap 10), each 300 high, `Surface`, content at the bottom: the character image (height 240) then the label 16/700 "Female" / "Male". Image: `getAvatar("female", "average", "never").source` and the male equivalent from `lib/body/avatars.ts`. Selected card: 2px ink ring. At the bottom of the screen: `LockIcon` 18 + "Used for your plan and your answers. Never sold." 13/500.

**Behaviour:** tapping a card saves and advances (keep `useAdvanceAfterPick`). Each card is a `radio` with label "Female" / "Male".

---

## OB-03 · Why are you doing this (screen 03)

**File:** `components/onboarding/steps/basics/OnboardingMotivation.tsx`.

Multi-select `Choice` cards with `multi` and a family tile each. Keep the existing option values; map the visuals:

| Existing label | Subtitle | Family / icon |
| --- | --- | --- |
| My health | Feel better, live longer | fiber / `HeartIcon` |
| My family | Keep up with the people I love | water / `UsersIcon` |
| Confidence | Like what I see in the mirror | protein / `StarIcon` |
| To get strong | Lift more, move better | train / `DumbbellIcon` |
| A big day | A wedding, a trip, an event | carbs / `CalendarIcon` |
| To prove something | Mostly to myself | grey tile (fill + textSecondary) / `FlagIcon` |

Title "Why are you really doing this?", description "Pick all that apply. On hard days we'll remind you." Primary "Continue".

---

## OB-04 · A big day (screen 04)

**File:** `components/onboarding/steps/basics/OnboardingEventDate.tsx`. Shown only when "A big day" was picked (existing `skip` rule).

Three `WheelPicker` columns (day, month, year), ratio 1 : 1.4 : 1. The selected row has a `surface` band behind it (radius 16, card shadow), selected text 30/800, others 22/600 fading. Under the wheels, a card: `IconTile` carbs `FlagIcon` 40 + "12 weeks from today" 16/700 + "Enough time to lose about 6 kg safely" 13/500. Compute the weeks and the safe loss (0.5 kg per week, rounded down) in a pure function in `lib/onboarding/` with a test.

Bottom: secondary large button "No fixed date yet" (keeps the existing clear-and-advance behaviour) above primary "Continue".

---

## OB-05 · Year of birth (screen 05)

**Files:** `OnboardingBirthDate.tsx`; `OnboardingBirthMonth.tsx` (only shown at the 18-year boundary, same look).

Title "What year were you born?", description "Your body uses a little less energy each decade." One centred `WheelPicker` with the same selection band as OB-04. Under it, 13/500 centred: "You'll be 30 this year" (computed). Keep the existing adult check.

---

## OB-06 · Health check (screen 06)

**File:** `OnboardingSafety.tsx`.

Title "Does any of this apply to you?", description "These don't stop your plan. They make it gentler." Multi-select `Choice` cards, no tiles. Use the existing labels; write the subtitle as what changes:

| Label | Subtitle |
| --- | --- |
| None of these | (none) |
| PCOS or PCOD | Steady pace, more protein, fewer refined carbs |
| Hypothyroidism | Steady pacing, no crash cuts |
| Prediabetes | Carbs spread through the day |
| Pregnant or breastfeeding | No weight loss target |

Keep "None of these" exclusive (selecting it clears the others, and the reverse), as the code does today. If an option exists in code that is not in this table, keep it and write a subtitle in the same style.

Under the list: `InfoIcon` 18 + "Ripe is not medical advice. Check big changes with your doctor." 13/500.

---

## OB-07 · Height (screen 07)

**File:** `OnboardingHeight.tsx`.

Title "How tall are you?". `SegmentedControl` (width 180) "cm" / "ft · in". The value centred at 72/74 800, unit 20/700 `textSecondary`. Under it a horizontal ruler the user drags: ticks every 1 cm (short, 20 high), every 5 (32), every 10 (44) in `#C4C5CB`, the centre indicator 3 × 56 ink. Labels under every 10. Under the ruler, the other unit 13/500 ("5 ft 8 in").

If a drag ruler is too much work, use `WheelPicker` horizontally or vertically with the same big value above; note it in the PR. Snap with a light haptic on each whole cm (`haptic.selection()` or the closest name in `lib/ui/haptics.ts`).

---

## OB-08 · Weight (screen 08)

**File:** `OnboardingWeight.tsx` (and `OnboardingNumberInput.tsx` if it uses it).

Title "What do you weigh today?", description "Morning weight is best, but a guess is fine." Segmented "kg" / "lb" (width 180). Value 72/74 800 with a visible caret. Use `keyboardType="decimal-pad"` and auto-focus so the number pad opens at once. The "Continue" button sits directly above the keyboard.

---

## OB-09 · Waist, optional (screen 09)

**File:** `OnboardingWaist.tsx`.

Title "Your waist, if you know it", description "It tracks fat loss better than the scale. You can add it later." A card 190 high: on the left a 150 × 190 crop of the character's torso (`getAvatar(sex, currentLook, "never")`, image height 420, positioned so the belly button sits at about 100 from the top), with a dashed ink line (3 wide, dash 6 / 4) across the belly. On the right: "Around the belly button" 16/700 and "Breathe out, tape snug but not tight." 13/500. Then a card: "Waist" 16/700 and a `Stepper` (value in cm) + "cm".

Bottom: `text` button "Skip for now" above primary "Continue". Skip must leave the value empty.

---

## OB-10 · Exercise (screen 10)

**File:** `OnboardingActivityLevel.tsx`.

Title "How much do you exercise?", description "Workouts or sports only. Walking comes next." Single-choice `Choice` cards (no tiles), auto-advance:

| Label | Subtitle |
| --- | --- |
| Not at the moment | That is a fine place to start |
| Once or twice a week | A class, a game, a run |
| 3 or 4 times a week | Regular gym or sport |
| 5 or more times a week | Training most days |

Map to the existing option values in `components/onboarding/activityOptions.ts`; do not change the values.

---

## OB-11 · Daily movement (screen 11)

**File:** `OnboardingDailyMovement.tsx`.

Title "What's your day like?", description "Apart from exercise." Single-choice with tiles, auto-advance:

| Label | Subtitle | Tile |
| --- | --- | --- |
| Mostly sitting | Desk job, under 5,000 steps | grey / `SmartphoneIcon` |
| On my feet a bit | Some walking, 5,000 to 8,000 | water / `FootprintsIcon` |
| On my feet a lot | Retail, teaching, 8,000 to 12,000 | fiber / `FootprintsIcon` |
| Physical work | Lifting, building, farm work | carbs / `PackageIcon` |

Under the list: `LightbulbIcon` + "Connect Health later and we'll use your real steps."

---

## OB-12 · Push-ups (screen 12)

**File:** `OnboardingPushups.tsx`.

Title "How many push-ups can you do in a row?", description "Proper ones, no rest. Not sure? Try now, we'll wait." Centre: − button (56 round `fill`), the number 80/82 800, + button. Under it a row of chips for quick ranges: "0", "1 to 5", "6 to 15", "16 to 30", "30+"; the chip containing the current number is selected. Under that a card: `IconTile` train 40 + a level name 16/700 + what it means 13/500. Levels (pure function with test): 0 → "Starting point" / "We'll begin with knee push-ups"; 1 to 5 → "Building up" / "Incline push-ups to start"; 6 to 15 → "Good base" / "We'll start you on standard push-ups"; 16 to 30 → "Strong" / "Harder variations are in"; 31+ → "Very strong" / "Weighted and explosive work".

---

## OB-13 · Joints and injuries (screen 13)

**File:** `OnboardingInjuries.tsx`.

Title "Any joint pain or injuries?", description "We'll leave out exercises that stress them and use safer ones." Body-area chips 44 high (radius 22, 15/600): use the existing option list. Under the chips, when at least one is selected, a card "WE'LL ADJUST" (overline) listing 3 swaps: struck-through old exercise in `textSecondary`, a chevron, the safer one 15/600. Get the swaps from the existing workout or injury logic if there is a mapping (search `lib/workout/` for injury); if there is none, show this card only with a static example list per area and note it in the PR.

Bottom: secondary large "No joint pain or injuries" (selects the existing "none" value and advances), then primary "Continue".

---

## OB-14 · Body today (screen 14)

**Files:** `OnboardingLook.tsx`, `components/body/LookGrid.tsx`.

Title "Which shape looks most like yours?", description "Just the closest one." A 3 × 2 grid, gap 10. Each cell: `Surface` 206 high, the character (`getAvatar(sex, band, "never")`) at height 170 at the bottom, then the label 13/500. Selected: 2px ink ring, label 13/700 ink. Labels by band, in order: ultra_lean "Very lean", lean "Lean", fit "Toned", average "Average", obese "Soft", severely_obese "Fuller". Never show the internal band names to the user. Auto-advance on tap (keep existing behaviour). Each cell is a `radio` labelled with its visible label.

---

## OB-15 · Goal (screen 15)

**File:** `components/onboarding/steps/goal/OnboardingTwinGoal.tsx`. It already has a goal carousel, paces and plan time. Keep all of that logic.

**Layout:** title "Where do you want to get to?". A card with two characters side by side, bottom aligned, a 28 chevron between them: left "Today" (current look, height 250, opacity 0.5) with the current weight 16/700; right "Goal" (from `getTwinAsset` for the chosen goal, height 250) with the goal weight. Then a card: "Goal weight" + `Stepper` + "kg". Then "Pace" 13/700 and a `SegmentedControl` with the existing paces, named "Gentle", "Steady", "Faster". Under it, 13/500 centred: "0.5 kg a week · around April" (from `formatPlanTime`).

If the existing carousel of goal options is kept, put it in place of the two-figure card and keep the same "Today / Goal" labels under each card.

---

## OB-16 · Making your plan (screen 16)

**File:** `components/onboarding/steps/end/OnboardingCreatingPlan.tsx`.

Centred, top padding 130: progress ring 120 / stroke 10 with the percent, title "Making your plan". A card listing 5 steps, each row: a 22 status circle (done = ink with white check; current = spinner; later = 2px `#D0D0D4` ring) and text 15/600 (later steps `textSecondary`). Steps:
1. "Worked out what your body uses"
2. "Set a safe pace" (append " for PCOS" when that was selected)
3. "Picked your protein target"
4. "Building your first week of meals"
5. "Choosing your workouts"

Tie progress to the real work the step already waits for; if it is a single wait, advance the list on a timer but never finish before the work does.

---

## OB-17 · Your plan (screen 17)

**File:** `components/onboarding/steps/end/OnboardingPlan.tsx` (also used by `app/app/(settings)/generateMacroTargets.tsx`; check both still look right).

**Keep:** `computeNutritionTargetsDetail`, `projectGoal`, checkpoints, `AnimatedNumber`, `PlanInfoSheet`.

**Layout, top to bottom:**
1. A 150-high row: left "YOUR DAILY TARGET" overline + the target (60/62 800, `AnimatedNumber`) + "kcal" 18/700 `textSecondary`; right, the goal character at height 150.
2. Card, the working: "Your body uses" / maintenance, "To lose 0.5 kg a week" / "− 500", divider, "Your target" / target (800). Values tabular. For gain or maintain goals, write the middle line to match ("To gain 0.25 kg a week" / "+ 250", or omit it for maintain).
3. Three tint cards (protein, carbs, fat): label 12/700, value 20/800 "110 g".
4. Card with two rows: `IconTile` fiber `FlagIcon` + "Reach 68 kg around April" / "9 kg in about 18 weeks"; `IconTile` train `DumbbellIcon` + "3 workouts a week" / "45 min, home or gym".
5. 13/500 centred: "It adjusts every Monday from what you actually eat and weigh."

**Bottom:** primary "Start with 2,100" (the real number), then `text` "Adjust the pace" which goes back to the goal step.

---

## OB-18 · Reminders (screen 18) · NEW STEP

**Files:** new `components/onboarding/steps/end/OnboardingReminders.tsx`; add it to the `steps` array in `Onboarding.tsx` after `revealStep`. Use `lib/notifications/notifications.ts` for the permission request and `lib/notifications/planner.ts` for the defaults (read both first).

**Layout:** title "A nudge at the times you eat", description "Only if you haven't logged yet. Never more than 3 a day, and they stop on their own if you ignore them." A dark preview block (`#2C2C33`, radius 30, padding 16): clock "1:40" 44/300 white, then two notification previews (white 90% background, radius 18): "Lunch?" / "Tap to log dal, rotis and curd again." / "now"; "Ripe" / "Water: you are at 1 of 2.5 L." / "2h ago". Then a card with three rows and `Switch`es, all on: "Meals" / "At your usual times", "Water" / "Twice in the afternoon", "Weekly report" / "Monday, 9 AM".

**Bottom:** primary "Turn on reminders" → save the switches, then request the OS permission. `text` "Not now" → save all as off, no permission prompt, advance. If the OS permission is denied, save the switches anyway and advance without an error.

---

## OB-19 · Save your plan (screen 19) · NEW STEP

**Files:** new `components/onboarding/steps/end/OnboardingSave.tsx`, after OB-18. Use `lib/auth/` (read `authModalBus` and `authHelpers`) for sign-in. Skip this step if the user is already signed in.

**Layout:** top padding 96. A 64 tint card (fiber, radius 20) with a check 30 in fiber ink. Title "Your plan is ready. Save it?", description "So it's there on a new phone, and meals sync across devices." Buttons, gap 10: "Continue with Google" (white, card shadow, ink text), "Continue with Apple" (ink; iOS only), "Continue with email" (secondary large). Spacer. `text` "Not now, keep it on this phone". 13/500 centred: "By continuing you agree to the Terms and Privacy Policy." with both as links.

**Behaviour:** use only the sign-in methods the app already supports; hide buttons for methods it does not. After sign-in or "Not now", finish onboarding the same way the current last step does.

**Done when (phase):**
- [ ] A full run-through from a fresh install reaches Today with every step matching the reference.
- [ ] The existing onboarding Maestro flow passes, or the PR lists the selector changes needed.

---

## As built: where the app differs, and why

- **Consent (new, after OB-01):** before the first question, "Can we use your health details?" needs "I agree". "Share how I use the app" is a separate switch there, off by default. People who set up Ripe before this step are asked once over the app (`HealthConsentGate`); only Account and Delete account stay reachable without agreeing.
- **Health check (OB-06):** women can also pick "I'm pregnant" or "I'm breastfeeding", one at a time. Either one leaves "Stay as I am" as the only goal and turns off calorie cuts. Pregnant users skip the waist step. Both change later in You, Change goal, "Something else changed", "My health".
- **Weight (OB-08):** the title is "Your weight today", so the number clears the keypad on a 640 dp tall phone.
- **Waist (OB-09):** it still asks for the trouser size in inches. The body estimate is built on that, not on a tape measure.
- **Push-ups (OB-12):** the ranges follow the plan's own bands, which differ for men and women, so the words match what the plan does.
- **Injuries (OB-13):** the areas are the four the exercise engine knows. "We'll adjust" lists real swaps from the exercise library.
- **Goal (OB-15):** no stepper on the goal weight. It comes from the body picked, and a free number could contradict it.
- **Making your plan (OB-16):** "Building your first week of meals" is left out, because no meals are built at that point.
- **Reminders (OB-18):** the preview shows the real messages. Water reminders are new: 2 PM and 5 PM, only on a day with water still to drink.
- **Save (OB-19):** Email is the main button when Google and Apple are not set up.

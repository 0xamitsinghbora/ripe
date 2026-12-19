# Phase 01: Navigation and the capture bar

Today the app has five tabs (Today, Diet, Add, Workout, Profile) and a floating coach button. The redesign has four tabs (Today, Food, Train, You) and one **capture bar** that sits just above the tab bar on every tab. The capture bar replaces the Add tab and the coach button: you type, snap or say a meal, a set, your weight or a question, from anywhere.

Reference: every tab screen in `docs/ui/screens/*.png` (the bar with "e.g. 2 rotis and dal", a camera, a mic and a black send button). Typing state: `screens/2-today.png`, screen 03.

---

## N-01 · Four tabs, renamed

**Files:** `app/app/(tabs)/_layout.tsx`, `components/tabs/TabBar.tsx`, `components/tabs/constants.ts`.

**Keep:** route file names (`index`, `diet`, `workout`, `profile`, `add`), so deep links, notifications (`lib/notifications/useNotificationRoutes.ts`) and Maestro flows keep working. Keep every `testID`.

**Do:**
1. Titles: `index` → "Today", `diet` → "Food", `workout` → "Train", `profile` → "You".
2. Hide the `add` tab from the bar on both platforms (on the JS `Tabs`, set `href: null`; on `NativeTabs`, remove its `Trigger` and keep the route file). Do **not** delete `app/app/(tabs)/add.tsx` until N-05.
3. Icons (lucide): `HouseIcon`, `UtensilsIcon`, `DumbbellIcon`, `CircleUserRoundIcon` (already imported).
4. **TabBar look (Android JS bar):** no background pill; plain bar on `bg`, four equal columns, icon 22 above label 12/600. Active = `text` colour, label 800, icon stroke 2.3. Inactive = `textTertiary`, stroke 1.8. Bottom padding = safe-area inset + 8.

**Done when:**
- [ ] Four tabs show with the new names on Android and iOS.
- [ ] Opening `/app/(tabs)/add` by deep link still works (it is just not in the bar).

---

## N-02 · `CaptureBar` component

**Files:** new `components/capture/CaptureBar.tsx`, new `components/capture/useCaptureTarget.ts`, new `lib/capture/classifyCapture.ts` with `lib/capture/classifyCapture.test.ts`.

**Layout:** horizontal padding 16, top 8, bottom 6. Pill: `surface`, radius 28, padding 4 / 4 / 4 / 18, `shadows.float`. Inside, left to right:
- Text input, 16/500, placeholder in `textTertiary`. Single line, return key "send".
- Camera button: 44 round, icon `CameraIcon` 20 in `textSecondary`. `accessibilityLabel="Snap a meal"`.
- Mic button: 44 round, `MicIcon` 20. `accessibilityLabel="Say it"`.
- Send button: 44 round, ink background, `ArrowUpIcon` 18 in `onAccent`, stroke 2.4. `accessibilityLabel="Send"`. Disabled look (fill background, `textTertiary` arrow) when the input is empty.

**Placeholder per tab** (prop `placeholder`):
- Today and Food: "e.g. 2 rotis and dal"
- Train: "e.g. bench 3 × 8 at 50 kg"
- You: "e.g. 2 rotis and dal"
- Coach screen: "Ask anything"

**Classifying what was typed** (`lib/capture/classifyCapture.ts`, pure, tested). Input: the text. Output, one of:
- `{ kind: "question", text }` when it ends with "?" or starts with what, how, why, should, can, is, are, which, when (case-insensitive).
- `{ kind: "weight", kg }` for "weight 77.4", "77.4 kg", "I weigh 77". Use `lib/units/` for lb input.
- `{ kind: "water", ml }` for "water 500", "2 glasses of water" (1 glass = 250 ml).
- `{ kind: "set", text }` when it matches exercise patterns: contains "×" or "x" between numbers, or "sets", "reps".
- `{ kind: "meal", text }` for everything else.

Tests must cover each kind, empty input, extra spaces, Hindi-English mixes like "2 roti aur dal" (meal), and units.

**Behaviour on send:**
- `meal` → `logDescriptionMeal({ description: text, mealType: mealTypeForTime(now) })` from `lib/meal/logDescriptionMeal.ts`. Clear the input. Show the toast from N-04.
- `question` → `router.push({ pathname: "/app/(coach)/coach", params: { q: text } })`. The coach screen must read `q` and call `ask(q)` once on mount (add this to `coach.tsx`).
- `weight` → save with the same repository `components/weight/LogWeightModal.tsx` uses (read it to find it). Toast "Weight saved · 77.4 kg" with Undo.
- `water` → same store `useDayWater` / `components/nutrition/WaterQuickLog.tsx` uses. Toast "Water added · 1.7 of 2.5 L" with Undo.
- `set` → `router.push({ pathname: "/app/(workout)/voice-log", params: { text } })`. `voice-log.tsx` must accept `text` and skip recording, going straight to its review step.
- Camera → `router.push("/app/(add)/camera")`.
- Mic → opens the voice sheet (TD-07) for meals, or `voice-log` on the Train tab.

**Errors:** if logging fails, keep the text in the input and show `Toast` variant error: "Couldn't log that. Check your connection and try again." Never clear what the user typed on failure.

**Done when:**
- [ ] `classifyCapture` has at least 20 test cases and passes.
- [ ] All five kinds work from the Today tab.
- [ ] The bar never sits under the keyboard: it rises with the keyboard (`KeyboardAvoidingView` or `react-native-keyboard-controller` if it is already installed; check `package.json` first).

---

## N-03 · Typing suggestions (usual meals)

**Reference:** `screens/2-today.png`, screen 03.

**Files:** new `components/capture/CaptureSuggestions.tsx`.

When the input is focused, a sheet rises above the bar (it is part of the bar's container, not a modal). It shows up to 3 suggestions:
- Overline: "DINNER · USUAL MEALS" (meal slot from `mealTypeForTime`, upper case).
- Rows: `IconTile` (family by slot), name 16/600, meta "445 kcal · 4 times this week" 13/500, trailing 36 round `fill` "+" button.
- Source: `useFrequentFoods()` and `useRecipes()` from `lib/db/hooks.ts`, plus saved shortcuts from `lib/db/repositories/foodShortcutsRepository`. Filter by what is typed (case-insensitive substring); when empty, show the top 3 for this slot.
- Tapping "+" logs that meal at once (same path the current "Log again" uses in `manual-meal.tsx` with `mode: "saved"`; read it) and shows the N-04 toast.

**States:** no matches → hide the sheet (do not show "No results").

---

## N-04 · "Logged" toast with Undo

**Reference:** `screens/2-today.png`, screen 06.

After any log from the capture bar: `Toast.show({ message: "Dinner logged · 370 kcal left", action: { label: "Undo", onPress } })`. The kcal left comes from the same totals `HomeDailySummary` uses. Undo deletes the meal just created (find the delete function the meal screen uses). Also fire `haptic.success()` (check `lib/ui/haptics.ts` for the name).

---

## N-05 · Remove the Add tab and the coach button

> **Status:** the tab, the coach button and `CoachFab.tsx` are gone. `add.tsx` still opens by link and is deleted once TD-02, TD-10 and TR-04 give its last actions a home (phase 05). Until TD-07, the mic types what you say into the bar.

**Files:** `app/app/(tabs)/_layout.tsx`, `app/app/(tabs)/add.tsx`, `components/coach/CoachFab.tsx`.

Only after N-02 to N-04 work:
1. Remove `<CoachFab>` from both layouts. Keep the `CoachFab.tsx` file until no import remains, then delete it.
2. Move the remaining Add-tab actions to their new homes, then delete `add.tsx`:
   - "Log weight" → Today mini card (TD-02) and Progress (TD-20).
   - "Start / Resume workout" → Train tab (TR-04) and the workout mini bar (TR-10).
   - "Quick add" (nutrition numbers) → the "Add by hand" screen (TD-10) as a segment.
   - Water → Today mini card.
3. Search `.maestro/` for `add` tab selectors and update the flows to use the capture bar. Run one flow locally if the e2e setup is available (`npm run e2e:flow -- <id>`), otherwise list the flows you changed in the PR.

**Done when:**
- [ ] No floating button on any screen.
- [ ] Every action that was on the Add tab is reachable in two taps or fewer from Today.

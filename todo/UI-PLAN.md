# UI Overhaul — Plan & Phased Roadmap

Make Flow look and feel like a top-tier health app (Cal AI, Hevy, Cronometer)
instead of a generic AI-generated template. This is a design-system-first plan:
fix the foundation once, then roll it through every screen.

**Platform reality:** development and testing happen on Windows with the Android
emulator (`Small_Phone`). Every decision must look right on **Android first**,
with iOS parity. No iOS-only features (Liquid Glass, SF Symbols) as load-bearing
parts of the design — they can be progressive enhancements only.

---

## 1. Diagnosis — why it looks like "AI slop"

Measured from the codebase (Nov 2026):

| Problem                    | Evidence                                                                                                                                                                                                        | Effect                                                          |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| Tailwind default palette   | `lib/ui/getColor.ts` is literally Tailwind's 500/400 swatches (blue-500 primary, emerald, amber, violet…). Plus ~100 raw hex/rgba literals across **28 files** (`#10b981` ×25, `#f59e0b`, `#3b82f6`, `#8b5cf6`) | Instantly recognisable "template" look; colors carry no meaning |
| Tiny text, always bold     | `Text` usage: 363 of 487 calls are size **≤14** (`12` ×173, `14` ×130, `10` ×60). Weight `600`/`700` used 252 times, `400` almost never                                                                         | No hierarchy — everything is small _and_ shouting               |
| No spacing / radius system | 14 different radii (`1, 2, 3, 4, 5, 6, 8, 10, 12, 13, 14, 16, 18, 20, 21, 22, 25, 30, 40, 999, 9999`); spacing values `2,4,6,8,10,12,14,16,20` used ad hoc                                                      | Things don't line up; feels assembled, not designed             |
| Card soup                  | `components/ui/Card.tsx` = border + shadow + radius 16, used in **31 files**                                                                                                                                    | Every block is a box; no visual grouping or rhythm              |
| Generic font               | Inter at 9 weights                                                                                                                                                                                              | Fine font, but the default choice of every generated app        |
| Mixed icon sets            | lucide (85 files), tabler (1), `@expo/vector-icons` dependency, `expo-symbols`                                                                                                                                  | Inconsistent stroke weights and metaphors                       |
| Almost no haptics          | `expo-haptics` used in **2 files**                                                                                                                                                                              | App feels dead under the finger                                 |
| Gradients as decoration    | `LinearGradient` in home screen, charts, pickers                                                                                                                                                                | Dated, noisy                                                    |
| Giant screens              | `diet.tsx` 1028 lines, `workout.tsx` 413 lines                                                                                                                                                                  | Hard to restyle consistently; logic and layout tangled          |

The library stack is **not** the problem — Reanimated 4, Skia, Gesture Handler,
bottom-sheet, Haptics, MMKV are what the winning apps use. The problem is
missing design decisions.

---

## 2. North star — what we are copying (principles, not pixels)

| App            | Take this                                                                                                       | Leave this                             |
| -------------- | --------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| **Cal AI**     | Monochrome base, one huge number per screen, one bold black/white CTA, generous whitespace, 3 macro colors only | Paywall aggressiveness                 |
| **Hevy**       | Grouped lists instead of cards, dense-but-calm workout logging, satisfying set completion, great charts         | Blue-everything                        |
| **Cronometer** | Color only when it means something (under / on / over target), tabular data done cleanly                        | Visual clutter in micronutrient tables |

### Design principles (the rules every PR is judged against)

1. **Neutrals do 90% of the work.** Color is reserved for meaning: macros, status, the one primary action.
2. **One hero per screen.** Each screen has one thing that is visually loudest (usually a number). Everything else steps back.
3. **Hierarchy through size and color, not weight.** Body text is regular (400). Secondary text is grey, not smaller-and-bolder.
4. **Group, don't box.** Use grouped list sections and whitespace. A surface (card) is for things that are genuinely separate objects.
5. **Numbers are the product.** Tabular figures, large sizes, units in a lighter style (`2,140` **kcal**), animated when they change.
6. **Every touch answers back.** Press scale + haptic on actionable elements; spring physics for motion.
7. **Tokens only.** No raw hex, font sizes, or radii in feature code. Ever.

---

## 3. Design spec (the system)

All values below are **starting proposals** — tune on device in Phase 1, then freeze.

### 3.1 Color tokens

Semantic names replace the Tailwind palette. Feature code only uses these.

| Token                   | Light                 | Dark                     | Use                                               |
| ----------------------- | --------------------- | ------------------------ | ------------------------------------------------- |
| `bg`                    | `#F4F4F2`             | `#000000`                | Screen background                                 |
| `surface`               | `#FFFFFF`             | `#121214`                | Grouped sections, sheets                          |
| `surfaceRaised`         | `#FFFFFF`             | `#1C1C1F`                | Floating elements, popovers                       |
| `fill`                  | `#EAEAE7`             | `#232326`                | Progress tracks, input backgrounds, chips         |
| `separator`             | `rgba(0,0,0,0.07)`    | `rgba(255,255,255,0.08)` | Hairlines between rows                            |
| `text`                  | `#0E0E10`             | `#F4F4F5`                | Primary text                                      |
| `textSecondary`         | `#6C6C72`             | `#9C9CA3`                | Labels, metadata                                  |
| `textTertiary`          | `#A3A3A8`             | `#5F5F66`                | Placeholders, disabled, units                     |
| `inverse` / `onInverse` | `#0E0E10` / `#FFFFFF` | `#F4F4F5` / `#0E0E10`    | **Primary CTA** (Cal AI-style black/white button) |
| `accent`                | _decision D1_         | _decision D1_            | Selection, links, active toggles — used sparingly |
| `protein`               | `#E5604D`             | `#F07A68`                | Macro                                             |
| `carbs`                 | `#E3A03A`             | `#F0B65A`                | Macro                                             |
| `fat`                   | `#4A86E0`             | `#6B9EEC`                | Macro                                             |
| `calories`              | = `text`              | = `text`                 | Calories stay neutral (hero number)               |
| `success`               | `#2F9D6A`             | `#4CC38A`                | On target, set completed                          |
| `warning`               | `#D48A1E`             | `#E8A443`                | Approaching limit                                 |
| `danger`                | `#D6453B`             | `#EF6A60`                | Over limit, destructive                           |

Micronutrient colors (fiber, sugar, sodium…) are **removed** as distinct hues —
micros render in neutrals with status color only when off-target (Cronometer rule).

### 3.2 Typography

**Font:** system font (Roboto on Android, SF Pro on iOS) — _decision D2_. Drop
`@expo-google-fonts/inter`. Keep the existing RTL font logic in
`lib/ui/resolveFontFamily.ts`.

Replace free-form `size`/`weight` props with **named variants**:

| Variant    | Size / line height | Weight | Notes                                                |
| ---------- | ------------------ | ------ | ---------------------------------------------------- |
| `display`  | 48 / 52            | 700    | Hero numbers only. `tabular-nums`, letter-spacing −1 |
| `title1`   | 28 / 34            | 700    | Screen titles (large header)                         |
| `title2`   | 22 / 28            | 600    | Section heroes, sheet titles                         |
| `headline` | 17 / 22            | 600    | Row titles, card titles                              |
| `body`     | 16 / 22            | 400    | Default                                              |
| `subhead`  | 14 / 20            | 400    | Secondary info (use `textSecondary`)                 |
| `caption`  | 12 / 16            | 500    | Metadata, units, tab labels — never for content      |

Plus a `numeric` boolean prop that applies `fontVariant: ['tabular-nums']`.
Minimum content size is 14; `10` is banned.

### 3.3 Spacing, radius, elevation

- **Spacing scale (4pt):** `xs 4 · sm 8 · md 12 · lg 16 · xl 24 · 2xl 32 · 3xl 48`
- **Screen gutter:** 16. **Section gap:** 24–32. **Row height:** min 52 (touch target ≥ 48).
- **Radius:** `sm 8` (chips, inputs) · `md 14` (rows, small surfaces) · `lg 22` (sections, sheets, hero cards) · `full` (pills, avatars). Nothing else.
- **Elevation:** surfaces are separated from `bg` by color contrast, **not shadow**.
  Shadows only on floating elements (FAB, toasts, popovers). No borders on surfaces.

### 3.4 Motion & haptics

| Token                  | Value                     | Use                                    |
| ---------------------- | ------------------------- | -------------------------------------- |
| `spring.snappy`        | damping 20, stiffness 300 | Press feedback, toggles                |
| `spring.smooth`        | damping 26, stiffness 180 | Layout changes, sheets, progress rings |
| `press.scale`          | 0.97                      | All pressables                         |
| `duration.fast / base` | 150 / 250 ms              | Fades, color changes                   |

| Haptic                | When                                                     |
| --------------------- | -------------------------------------------------------- |
| `selection`           | Segmented control, wheel picker tick, day selector       |
| `impactLight`         | Primary button press, tab switch                         |
| `notificationSuccess` | Meal logged, set completed, workout finished, target hit |
| `notificationWarning` | Destructive confirm                                      |

Respect reduced-motion (`useReducedMotion` from Reanimated).

### 3.5 Icons

One set: **lucide** (already in 85 files). Wrap in `components/ui/Icon.tsx` with
fixed sizes (`16 / 20 / 24`) and one stroke width (`1.75`). Remove
`@tabler/icons-react-native`. `expo-symbols` only as an optional iOS
enhancement inside the wrapper.

---

## 4. Decisions (resolved 2026-11-22)

Direction from owner: **clean, premium, Cal AI-like. Take full inspiration from
Cal AI, Hevy and Cronometer.** Cal AI sets the visual language; Hevy sets the
workout patterns; Cronometer sets the nutrient-detail patterns.

| #   | Decision               | Resolution                                                                                                                                                                                                                                |
| --- | ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | Brand accent color     | **Monochrome — no colored brand accent.** `accent` = `text` (black in light, white in dark). Primary CTAs are the black/white `inverse` pill. The only hues in the app are the 3 macro colors and status colors (success/warning/danger). |
| D2  | Font                   | **System font** (Roboto / SF Pro). Drop Inter.                                                                                                                                                                                            |
| D3  | "Add" entry point      | **Cal AI-style floating + button**, bottom-right, replacing the centre tab button.                                                                                                                                                        |
| D4  | Tab bar implementation | Spike `expo-router/unstable-native-tabs`; fall back to restyled JS tabs if blocked. Either way: Cal AI-style minimal bar, monochrome icons.                                                                                               |
| D5  | Default theme          | Follow system; light and dark designed as equals. Light is the reference look (Cal AI).                                                                                                                                                   |

---

## 5. Roadmap

Each phase ships independently and leaves the app in a better state. Sizes:
**S** ≈ 1–2 sessions, **M** ≈ 3–5, **L** ≈ 6+.

```
P0 Guardrails ─► P1 Tokens ─► P2 Primitives ─► P3 Shell ─► P4 Today + Logging ─► P5 Diet/Workout/Profile ─► P6 Charts ─► P7 Polish
```

---

### Phase 0 — References & guardrails · S

**Goal:** stop the bleeding and give agents a concrete visual target.

Tasks

- [x] Build a reference board in `todo/ui-refs/`: 10–15 screenshots (Cal AI home, log result, macro detail; Hevy workout log, exercise history, charts; Cronometer diary). Extract frames from `todo/cal-ai.mp4`.
- [~] Capture **before** screenshots of every tab + key flows, light and dark, on `Small_Phone` → `todo/ui-refs/before/`.
- [ ] _(deferred)_ Install design skills for agents: Anthropic `frontend-design` plugin (via `/plugin`) and Expo's official agent skills (`expo/skills`, e.g. `building-native-ui`) — verify both are current before installing.
- [x] ESLint guardrails in `eslint.config.mjs` (warn first, error after Phase 5):
  - `no-restricted-syntax` on string literals matching `/^#[0-9a-f]{3,8}$/i` and `/^rgba?\(/` in `components/**` and `app/**`
  - `no-restricted-imports` for `@tabler/icons-react-native`, `@expo/vector-icons`, `expo-linear-gradient` (except allow-listed files)
- [x] Resolve decisions D1–D5.

Done when: reference board exists, lint warns on new hex literals, decisions recorded in this file.

> **Status (2026-11-22): done.** References in `todo/ui-refs/` (see `INDEX.md`). Before
> screenshots only for Home; the rest are captured per screen as each phase touches it.

---

### Phase 1 — Foundation tokens · M

**Goal:** one source of truth for every visual value.

Tasks

- [x] Create `lib/ui/tokens.ts`: `space`, `radius`, `typeScale`, `spring`, `duration`.
- [x] Rewrite `lib/ui/getColor.ts` palettes to the semantic tokens in §3.1. Keep the `getColor` / `useColors` API (worklet-safe) so call sites keep working.
- [x] Temporarily alias old names → new tokens (`base→surface`, `background→bg`, `foreground→text`, `mutedForeground→textSecondary`, `muted→fill`, `secondary→separator`, `primary→accent`, `carb→carbs`…). Mark aliases `@deprecated`.
- [~] Delete the rainbow palette (`red…rose`) once call sites are migrated; replace raw hex in the 28 files (start with the top 10 listed in §1).
- [x] Switch to the system font in `resolveFontFamily.ts` (keep RTL branches); remove Inter loading and the dependency.
- [x] Add `lib/ui/haptics.ts`: `haptic.selection()`, `.light()`, `.success()`, `.warning()` — no-ops on web.
- [x] Rework `getShadow.ts` to two levels: `floating` and `overlay`.

Acceptance

- Zero hex/rgba literals in `components/` and `app/` (except allow-listed Skia shaders).
- Light and dark both render with no unreadable text (check contrast ≥ 4.5:1 for `text`/`textSecondary` on `bg` and `surface`).
- App boots with no Inter font load.

> **Status (2026-11-22): done.** All hardcoded colors in `app/` and `components/` now go
> through tokens (exceptions: `PlateVisualizer` illustration greys; routine tag colors live in
> `tokens.routineColors` because they are persisted). Rainbow names remain as aliases folded
> into the semantic palette — remove as screens are rebuilt. Inter is only still loaded by the
> Skia charts (`Chart`, `SimpleChart`, `WeightPicker`) — replace with `matchFont` in Phase 6,
> then drop `@expo-google-fonts/inter`. Verified on emulator in light and dark
> (`todo/ui-refs/progress/p1-*`).

---

### Phase 2 — Core primitives · M

**Goal:** a small kit that makes the right thing the easy thing.

| Component                                                                     | Change                                                                                                                                                                                                        |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Text`                                                                        | `variant` prop (§3.2) + `color` token name + `numeric`. Keep `size`/`weight` as deprecated escape hatch; codemod common mappings (`10/12→caption`, `14→subhead`, `16→body`, `18/20→headline`, `24/28→title1`) |
| `Button`                                                                      | Variants reduced to `primary` (inverse, Cal AI black pill), `secondary` (fill), `ghost`, `destructive`. Sizes `md` (48) / `lg` (56). Built-in press scale + `haptic.light()`                                  |
| `PressableScale` _(new)_                                                      | Shared press-feedback wrapper used by rows, chips, cards                                                                                                                                                      |
| `Surface` _(replaces Card)_                                                   | `surface` bg, `radius.lg`, no border, no shadow. Padding from tokens. `Card` re-exports it during migration                                                                                                   |
| `ListSection` + `ListRow` _(new)_                                             | Hevy/iOS-settings-style grouped lists: title, subtitle, leading icon, trailing value/chevron/switch, hairline separators inset to text                                                                        |
| `Stat` _(new)_                                                                | Big number + unit + label, e.g. `2,140 kcal · left`. Animated value via `react-native-animateable-text`                                                                                                       |
| `MacroRing` / `ProgressRing`                                                  | Rebuild `CircularProgress` on tokens: track = `fill`, round caps, spring-animated, optional centre `Stat`                                                                                                     |
| `MacroBar` _(new)_                                                            | Thin horizontal progress with label + `x / y g`                                                                                                                                                               |
| `ScreenHeader`                                                                | Large-title pattern (`title1`) that collapses to a compact header on scroll                                                                                                                                   |
| `SegmentedControl`, `Select`, `TextInput`, `BottomSheet`, `Toast`, `Skeleton` | Restyle to tokens; segmented + pickers fire `haptic.selection()`. Skeleton: flat shimmer on `fill`, no gradient                                                                                               |
| `Icon` _(new)_                                                                | lucide wrapper (§3.5)                                                                                                                                                                                         |
| `EmptyState` _(new)_                                                          | Icon + headline + one sentence + optional CTA                                                                                                                                                                 |

Also: a hidden dev screen `app/app/(settings)/design-system.tsx` that renders every
token and primitive in both themes — the visual regression check for later phases.

Acceptance

- Every primitive works in light/dark and RTL.
- Design-system screen shows all variants.
- `Card` has no remaining consumers that rely on its border/shadow.

> **Status (2026-11-22): done.** New: `PressableScale`, `Surface`, `ListSection`, `ListRow`,
> `Stat`, `ProgressRing`, `MacroBar`, `Icon`, `EmptyState`. `Text` has `variant` / `tone` /
> `numeric`; `Button` fires a light haptic; `Card` now renders `Surface`; `Skeleton` is a flat
> pulse (no gradient); `SegmentedControl` fires a selection haptic; Toast/BottomSheet on tokens.
> Dev screen: `app/app/(settings)/design-system.tsx` → `ripe://app/design-system`.
> Not done: `ScreenHeader` large-title collapse (moved to Phase 3), RTL visual pass (Phase 7).
>
> **Known issue (pre-existing, app-wide):** most screens read colors in module-scope
> `StyleSheet.create` / worklets, so they freeze to the scheme active at module load —
> switching theme at runtime only fully applies after an app restart. Everything rebuilt in
> Phases 3–5 must read colors via `useColors()` at render time (all new primitives do), which
> retires this screen by screen.

---

### Phase 3 — App shell & navigation · S–M

**Goal:** the frame around every screen feels native.

Tasks

- [ ] Spike native tabs (D4) on Android emulator; evaluate label/icon styling, badge support, and the active-workout mini bar overlay. Decide and record.
- [ ] Tab bar: 4 tabs (Today, Diet, Workout, Profile), `caption` labels, `textTertiary` inactive / `text` active, no top border — background `bg` with hairline `separator` only on scroll.
- [ ] Floating **+** button (D3): 56dp, `inverse` color, `floating` shadow, opens an action sheet (Scan meal · Barcode · Manual entry · Start workout) with spring-in.
- [ ] Restyle `ActiveWorkoutMiniBar` as a compact floating pill above the tab bar (Hevy-style): elapsed timer, current exercise, tap to expand.
- [ ] Standardise stack headers and screen transitions (native stack defaults; modals as sheets).
- [ ] Remove `tabBarButton` → `Button` hack in `app/app/(tabs)/_layout.tsx`.

Acceptance: tab switching has haptic + no layout jump; + button reachable one-handed; mini bar never overlaps content.

> **Status (2026-11-22): done.**
>
> - D4 resolved: **custom JS tab bar** (`components/tabs/TabBar.tsx`) instead of native tabs —
>   the Cal AI layout (tab pill + separate floating +) and the workout pill above it can't be
>   expressed with `unstable-native-tabs`. No spike needed.
> - Floating + opens `components/tabs/AddMenu.tsx` (Scan food · Describe meal ·
>   Start/Resume workout · Meal plan). Barcode stays inside Diet until Phase 4/5 lifts it out.
> - `ActiveWorkoutMiniBar` is now a black Hevy-style pill rendered _inside_ the tab bar, so it
>   never covers content. Timer bug fixed: `lib/workout/utils/formatElapsed` (h:mm:ss) and
>   sessions older than 12 h show "Unfinished workout".
> - `ScreenHeaderTitle revealOnScroll` fades the compact title in once the large
>   `ScreenMainTitle` (now `title1`) scrolls away; scroll shadow replaced by a hairline.
> - Follow-up for Phase 5: the discard-workout confirm is a native `Alert` (teal Material
>   buttons) — switch to the app's `AlertDialog`.

---

### Phase 4 — Hero flows: Today + meal logging · L

**Goal:** the two screens people see most should look like Cal AI's best.

**Today (`app/app/(tabs)/index.tsx`, `components/home/*`)**

- [ ] Layout top→bottom: compact header (date + avatar) → `HomeDaySelector` as a horizontal week strip (selected day = filled circle) → **hero**: calories remaining as `display` number inside a large ring → 3 macro mini-rings in a row (protein/carbs/fat, `x g left`) → "Recently logged" as a list of meal rows (thumbnail, name, kcal, macro dots, time).
- [ ] Remove the gradient from the home screen.
- [ ] Merge `HomeSummaryCard` / `HomeSummaryCardBig` into one hero component; micros (`HomeMicroSummary`) collapse into a single "Nutrients" row that navigates to the detail screen.
- [ ] Swipe between days with spring; ring values animate on day change.
- [ ] Empty day uses `EmptyState` with a "Scan your first meal" CTA.

**Logging flow (`(add)/camera`, `(meal)/meal`, `fix-meal`, `mealItem`)**

- [ ] Camera: full-bleed, minimal chrome — close (top-left), mode switch (Scan / Barcode / Label) as a pill segmented control at bottom, big shutter.
- [ ] Analysing state: photo thumbnail with a scanning shimmer + staged status lines ("Identifying foods… Estimating portions…") — not a spinner.
- [ ] Result screen: photo header that collapses on scroll, dish name `title1`, calories `display`, macro row, ingredients as `ListSection` with editable portions, sticky bottom `primary` "Log meal" button → `haptic.success()` + checkmark animation → back to Today with the ring animating up.
- [ ] Fix-meal / meal item: same row patterns; portion editing via bottom sheet with wheel/slider + live macro preview.

Acceptance: side-by-side with the reference board, a stranger can't tell which is the "real" app at a glance. Before/after screenshots committed to `todo/ui-refs/after/`.

> **Status (2026-11-22): mostly done.**
>
> - Today: week strip with Cal AI ring rule (dashed/green/amber/red), "X Calories left"
>   hero, Protein/Carbs/Fat "left" cards, photo meal rows (analysing + error states),
>   empty-state card, gradient removed. Micro page keeps value/target mode.
> - Camera: × / "Describe instead", corner frame, mode tiles (Scan food · Barcode ·
>   Scale · Gallery), flash + shutter; barcode mode hides the shutter (scans continuously).
> - Meal result: full-bleed photo layout with rounded sheet + fading bar, staged
>   `AnalysingStatus`, Cal AI calorie/macro tiles and ingredient rows, "Fix results" /
>   "Done" (success haptic). Delete now returns to Today (was stuck on a loading screen).
> - **Not done yet:** servings −/+ stepper (needs a servings field on meals — data-model
>   change, ask first), Fix-meal and MealItem (portion sheet) restyle, day-swipe gesture,
>   ring-animates-up after logging. Carry into Phase 5.
> - Verification gap: recognition backend (`dev:server`) wasn't running, so results showed
>   "Untitled meal · 0 kcal"; layout verified with a real food photo.

---

### Phase 5 — Diet, Workout, Profile · L

**Diet (`app/app/(tabs)/diet.tsx`, 1028 lines)**

- [ ] Split into components first (no visual change), then restyle: meals grouped by time of day as `ListSection`s with per-section kcal totals; meal plan entry as one `Surface`.
- [ ] Nutrients screens (`nutrients`, `mealNutrients`, `mealItemNutrients`): Cronometer-style table — name, amount, `MacroBar` vs target, status color only off-target.

**Workout (`app/app/(tabs)/workout.tsx`, `components/workout/*`)**

- [ ] Workout home: "Start empty workout" primary button, routines as list rows, recent sessions as rows with volume/duration stats.
- [ ] Active session (`ActiveWorkoutModal`, `ExerciseCard`): Hevy pattern — exercise header row, set table (Set · Previous · kg · Reps · ✓), completed set row tints `success` at low opacity + `haptic.success()`; rest timer as a floating pill with progress.
- [ ] `WorkoutCompletedModal`: share-card style summary (big total volume `display` number, duration, PRs) — see the Hevy share card in `todo/` for the vibe.
- [ ] Remove the 18+ hardcoded colors in `ExerciseCard`, `workout.tsx`, `PlateVisualizer`, `CreateRoutineModal`.

**Profile & settings (`profile.tsx`, `(settings)/*`)**

- [ ] Profile header (avatar, name, goal summary) + everything else as `ListSection`/`ListRow` — the iOS Settings / Hevy profile pattern.
- [ ] Settings sub-screens: one consistent selection-list pattern (checkmark trailing) for language, units, theme, scale unit.

**Onboarding (`app/onboarding`, `components/onboarding/*`)**

- [ ] One question per screen, `title1` question, large selectable option rows, thin progress bar on top, sticky primary CTA. Height/weight as big satisfying sliders/wheels (already in `todo/TODO.txt`).
- [ ] Fix `OnboardingBodyGoal` (16 hardcoded colors).

Acceptance: lint rules from Phase 0 switched to **error**; no `Card` imports left; no screen file over ~400 lines.

> **Status (2026-11-22): part 1 done — Profile + Workout.**
>
> - Profile: avatar/goal hero, Weight · BMI · Goal weight tiles, grouped sections
>   (Body & goals, Plan, Preferences, Data). `SettingsItem`/`SettingsGroup` now wrap
>   `ListRow`/`ListSection`; `ListRow` keeps the title and truncates long values.
> - Workout tab: Hevy layout (quick start, segmented Routines/History/AI split, routine
>   cards with full-width "Start routine", empty states). In-screen active banner removed
>   (the pill covers it).
> - Log Workout: Hevy header + Duration/Volume/Sets row, flat exercise blocks, neutral rest
>   chips, completed set tints green with success haptic, rest timer as black pill with
>   progress line + buzz at zero. Native `Alert`s replaced by `AlertDialog` (new controlled
>   mode + `portalHost` so it renders inside native Modals).
>   **Part 2 done (2026-11-22):**
> - Diet: 1,028 → ~330 lines; pieces in `components/diet/`; large title + actions, plan hero
>   with macro bars, meal cards, toasts instead of alerts. Verified on device.
> - Nutrients: Cronometer tables (amount, % of target, shaded target band, status colors).
> - Workout: Hevy share-card summary, history cards, exercise picker. Summary card not
>   seen on device (needs a finished workout, which would write to history).
> - Appearance + Language: grouped single-select lists. Units / Scale unit keep their
>   layout (already on Surface + tokens).
> - Onboarding: continuous progress bar, `title1` questions, restyled `Select` with haptics.
>   Not seen on device — onboarding redirects once completed; check after a data reset.
> - Fix-meal copy; ingredient screen gets a −/+ portion stepper (field was read-only).
> - **Still open:** CreateRoutineModal restyle, switching Phase-0 lint rules to `error`,
>   servings stepper on whole meals (needs a data-model change).

---

### Phase 6 — Charts & data viz · M

**Goal:** Hevy-quality progress charts.

- [x] Restyle existing Skia charts (`components/workout/ui/Chart.tsx`, `SimpleChart.tsx`) to tokens first: no gradients, hairline grid in `separator`, single series color, round line joins, current-value dot.
- [x] Evaluate `victory-native` (Skia-based "XL" version) against the installed `@shopify/react-native-skia` 2.2.12 — adopt only if it is compatible and replaces enough custom code.
- [x] Interactions: press-and-drag scrubber with a value tooltip + `haptic.selection()` per data point; range selector (1M / 3M / 1Y / All) as segmented control.
- [x] Apply to: bodyweight, exercise history (`exercise/[id]`), score statistics, calorie/macro trends.

Acceptance: every chart readable in both themes; scrubbing at 60fps on the emulator.

> **Status (2026-11-23): done.**
>
> - `Chart` + `SimpleChart` (≈860 lines, gradients, horizontal panning, Inter font) replaced
>   by one primitive `components/ui/LineChart.tsx` (Cal AI look): hairline `border` grid with
>   left value labels, monotone-cubic line (no overshoot) with round caps/joins, dots only on
>   sparse series (≤16 points), ringed latest-value dot, draw-in animation. Scrub by horizontal
>   drag (vertical scroll still works) or long-press; inverse tooltip pill (value + date,
>   tabular), `haptic.selection()` per point. Colors via `useColors()` — live theme switch.
> - `victory-native` not adopted: it doesn't remove the scrubber/tooltip work and adds a
>   dependency; the custom chart is ~450 lines incl. interactions.
> - Skia text now uses `matchFont` (system font) in `LineChart` and `WeightPicker`;
>   `@expo-google-fonts/inter` removed.
> - New: `TrendCard` (inline card: title, latest/average + colored trend, 30-day chart),
>   `TrendStatisticsScreen` (full screen: range `SegmentedControl` 1M / 3M / 1Y / All,
>   footnote), `lib/workout/chart/rangeSeries.ts` (range → daily/weekly/monthly buckets,
>   trend %, averages), `useWeightUnit`, `useCalorieBuckets`.
> - Applied: exercise detail (rebuilt on `ScreenHeader` + large title + Score card + History;
>   rename is now a header pencil button), score statistics (overall + per exercise with
>   Score / 1 Rep Max switch), bodyweight statistics, new **Calories** card on Profile →
>   `ripe://app/calories` (daily average; days without meals skipped). Macro trends not added
>   yet (same `TrendCard` with `tone="protein"` etc. when wanted).
> - Perf (dev build, emulator, `dumpsys gfxinfo`): scrubbing 3.2% janky / p90 32 ms vs. 2.1% /
>   28 ms for a plain list scroll — i.e. at the emulator's baseline. The tooltip has a
>   precomputed fixed width; measuring it per frame had caused 12% jank.
> - Only verified with sample data (gallery `ripe://app/design-system` → "Line chart"); the
>   emulator has no workout/bodyweight/meal history, so real screens show empty states.
> - Screenshots: `todo/ui-refs/progress/p6-*`.

---

### Phase 7 — Motion, states & polish · M

- [ ] Loading: skeletons that match the final layout on every async screen.
- [ ] Empty and error states on every list/screen (`EmptyState`).
- [ ] Number transitions: calories, macros, volume animate on change everywhere.
- [ ] Layout animations (Reanimated `entering`/`layout`) for list inserts/removals — subtle, `spring.smooth`.
- [ ] Haptics audit against §3.4 table.
- [ ] Dark mode QA pass on every screen; RTL pass (Arabic/Hebrew) on key screens.
- [ ] Accessibility: font scaling up to 1.3× doesn't break layouts; touch targets ≥ 48dp; screen-reader labels on icon buttons.
- [ ] App icon, splash, and store screenshots refreshed to match the new look.
- [ ] Final before/after board for every screen.

> **Status (2026-11-23): done except owner-dependent items (icon/splash/store shots, before/after board).**
>
> - Live theme switching fixed app-wide. Three causes: (1) `getColor` is a worklet, so the
>   worklets transform captured `_scheme` by value at load — it now reads
>   `globalThis.__flowColorScheme`; (2) `ThemeProvider` set the global scheme in an effect (one
>   render late) — now synchronous; (3) the React Compiler memoized `getColor("x")` calls
>   (constant args). Codemods: 43 module-scope `StyleSheet`s with colors → `makeStyles` +
>   `useThemedStyles(makeStyles)`; 58 components that call `getColor` while rendering now
>   shadow it with `const getColor = useLegacyColor()` (scheme-bound, worklet-safe). Verified by
>   switching live on legacy screens (Exercises, Activity, Units, exercise detail).
> - Toast: inverse pill (accent bg), status icon only for success/error, no border (the old
>   border used CSS color _names_ like `"red"`), warning haptic on errors, `alert` role.
>   "Workout discarded" is now a neutral toast. Toast triggers in the design-system gallery.
> - Haptics audit vs §3.4: tab switch `light` (was `selection`); `WheelPicker` ticks per item;
>   `WeightPicker` ticks per whole kg/lb; destructive confirms `warning` (both AlertDialogs);
>   legacy workout `Button` primary presses `light`. Meal logged / set done / workout finished
>   already fired `success`.
> - Screen-reader labels on 29 icon-only buttons (header back/more, close X's, set
>   checkbox with `checked` state, favorite star, delete, add, regenerate…). Scan script idea:
>   brace-aware JSX match of `Button|Pressable|PressableScale|TouchableOpacity` whose only child
>   is an icon.
>   **Part 3 (2026-11-23):**
> - Number transitions: `useCountUp` (`lib/ui/useCountUp.ts`, 450 ms ease-out, honors reduce
>   motion, no count-up on mount) + `AnimatedNumber` primitive. Applied to the Today calorie
>   hero + macro cards, meal result tiles, live workout Volume/Sets, and `Stat` (integer values).
> - Layout animations: shared `listEntering` / `listExiting` / `listLayout` (`lib/ui/motion.ts`,
>   `spring.smooth`) on set rows, exercise blocks in the session, routines, history cards, and
>   Today's meal rows.
> - Empty states via `EmptyState`: session "Get started", exercise picker + Exercises list
>   (no matches / none yet), Activity day, exercise detail history.
> - Skeletons: the app's data is synchronous MMKV, so the only async screens are meal analysis
>   (`AnalysingStatus` + `WithSkeleton` tiles), meal item, diet/workout plan generation
>   (staged checklists). All already had layout-matching loading states, so nothing new was needed.
> - Touch targets: `Button size="sm"` pads its hit area to 48dp; `hitSlop` on the 10 icon
>   buttons under 44dp (scan in this session) and on the set-row badge/check/delete. Set-type
>   badge got a screen-reader label. Exercises-list star/trash stay 40dp wide (adjacent, full row height).
> - Font scale 1.3× (emulator): after a cold start all four tabs hold. Fixed: tab labels
>   (`maxFontSizeMultiplier` 1.15), Diet cost pill (wraps under calories), set-table header
>   (fixed-width columns don't scale; aligned with the row controls, incl. a delete-column
>   spacer; inputs 68→60dp; "PREVIOUS" → "PREV" to fit). Changing font scale _live_ leaves stale
>   text measurements (clipped labels) until restart — an RN/Android artifact, not a layout bug.
> - Dark mode: four tabs + Nutrients, Exercises, Activity, Units all clean.
> - RTL (Arabic): layout mirrors correctly (week strip, rings, macro bars, tab order). Fixed:
>   directional chevrons vanished in RTL — a `transform` style on a lucide SVG doesn't render on
>   Android. New `RTLMirror` wrapper (and `Icon flipRTL`) now used by `ListRow`, `TrendCard`,
>   meal-plan card, barcode results, legacy back buttons. Many strings are still untranslated
>   English in Arabic. That's a translation gap, not a UI one.
> - Lint guardrails switched from `warn` to `error`. The 3 remaining hits are justified inline
>   (picker edge fades in `WheelPicker`/`WeightPicker`, tabler avocado `FatIcon`).
> - Screenshots: `todo/ui-refs/progress/p7-*`.
>   **Earlier-phase leftovers closed (2026-11-23):**
> - CreateRoutineModal restyled (Hevy editor: name/notes/tag color, exercise blocks with
>   −/+ sets, reps, rest; disabled Save + inline hint instead of native `Alert`s; stable keys
>   so removing an exercise no longer shifts the inputs below).
> - Today: swipe the week strip or meal list horizontally to change day (selection haptic,
>   RTL-aware). Not on the macro carousel, which scrolls horizontally itself.
> - `Card` removed: all 17 users now on `Surface` (identical rendering), `components/ui/Card.tsx` deleted.
> - Screens under ~400 lines: meal plan 583→78 (reuses the Diet tab's view via new
>   `components/diet/DietPlanView.tsx`, so it got the same look), generate 748→376 (options in
>   `components/mealPlan/planOptions.ts`, generating state reuses `DietGenerating`), units
>   567→~160 (`SingleSelectSection` + `CountryPicker` in `components/settings/`).
>   `manual-meal.tsx` is 401.
> - Protein trend card on Profile + `(home)/protein` statistics screen (`useMacroBuckets`,
>   `tone` on `TrendCard`/`TrendStatisticsScreen`). Line color unverified on device (no meal data).
> - **Still open (needs owner):** app icon, splash and store screenshots (new artwork, owner's
>   call). Final before/after board: no systematic "before" captures exist, so it needs the
>   `main` baseline (`bbf6960`) run side by side (e.g. a worktree + second Metro port).

---

## 6. How to execute with agents

- One phase = one or more issues in `.scratch/` (see `docs/agents/issue-tracker.md`). Phases 4 and 5 split per screen.
- Every UI issue includes: the reference screenshot(s), the before screenshot, the primitives to use, and the acceptance criteria above.
- Agents must use tokens + primitives only; if a primitive is missing, add it to the kit (Phase 2 rules) rather than styling inline.
- Verify on the Android emulator in light **and** dark before closing an issue; attach after screenshots.

## 7. Risks

| Risk                                         | Mitigation                                                                              |
| -------------------------------------------- | --------------------------------------------------------------------------------------- |
| Big-bang restyle breaks screens              | Aliased color names (Phase 1) + `Card` re-export keep old code working during migration |
| `unstable-native-tabs` API changes           | Spike first (Phase 3); JS tabs fallback is fine                                         |
| Skia version pin conflicts with chart libs   | Restyle existing charts first; adopt a library only if compatible                       |
| Taste drift between agents                   | Principles (§2), the design-system screen, and the reference board are the tiebreakers  |
| Logic regressions while splitting `diet.tsx` | Split with zero visual change first, restyle in a separate step                         |

## 8. Definition of done (whole overhaul)

- No raw colors, font sizes or radii outside `lib/ui/`.
- ≤ 7 text styles, 4 radii, 1 icon set, system font.
- Every primary action gives haptic + visual feedback.
- Light, dark, and RTL verified on every screen.
- Before/after board shows every screen redesigned against the references.

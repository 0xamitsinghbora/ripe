# Phase 00: Foundation

Everything else depends on this phase. Do these tasks in order. After this phase, the whole app will already look different, because every screen reads the same tokens and shared components.

Reference for the whole phase: `docs/ui/look/light-and-dark.png` and the "Design tokens used" tables in `docs/ui/README.md`.

---

## F-01 · New colour tokens

**Files:** `lib/ui/theme.ts`, `lib/ui/tokens.ts`, `lib/ui/getColor.ts` (read only), `lib/ui/useColors.ts` (read only).

**Keep:** the `SemanticColors` key names, `palettes`, `ColorName`, `PillarKey`, `pillarColors` export names, and the `getColor` / `useColors` APIs. About 170 components call `color("accent")`, `color("diet")` and so on. Changing values, not names, restyles them all at once.

**Do:**

1. Replace the values in `light` and `dark` with these (RGB tuples, as the file already uses):

| Key | Light | Dark | Notes |
| --- | --- | --- | --- |
| bg | `#F6F6F3` | `#111113` | neutral off-white / near-black |
| surface | `#FFFFFF` | `#1B1B1F` | cards |
| surfaceRaised | `#FFFFFF` | `#232328` | sheets, menus |
| fill | `#EEEEEA` | `#26262B` | tracks, chips, steppers, inputs |
| border | `#EEEEEA` | `#26262B` | row dividers |
| text | `#17171B` | `#F2F2F4` | ink |
| textSecondary | `#5F6068` | `#A7A8B0` | |
| textTertiary | `#6F7078` | `#8C8D95` | still 4.5:1 on bg |
| accent | `#17171B` | `#F2F2F4` | the main action is ink, not a colour |
| accentSoft | `#EEEEEA` | `#26262B` | |
| onAccent | `#FFFFFF` | `#141416` | text on the main button |
| onColor | `#FFFFFF` | `#FFFFFF` | |
| diet | `#68A86A` | `#8CC98D` | = fibre data colour |
| workout | `#A086D2` | `#BCA6EC` | = training data colour |
| recovery | `#5E9AD8` | `#88B8EC` | = fat data colour |
| sleep | `#2FA6C0` | `#62C6DC` | = water data colour |
| protein | `#D47880` | `#EE98A0` | |
| carbs | `#BF8C3E` | `#E3B36A` | |
| fat | `#5E9AD8` | `#88B8EC` | |
| success | `#17171B` | `#F2F2F4` | success is ink, never green |
| warning | `#694500` | `#FBE2BF` | carbs ink; only for "needs attention" text |
| danger | `#76363D` | `#FFD3D6` | only for destructive actions (delete account) |
| info | `#2FA6C0` | `#62C6DC` | water |

2. Add a new export, `families`, with the soft colour families. Each family has `tint` (card background), `data` (bars, dots, rings) and `ink` (text on the tint):

```ts
export type FamilyKey = "protein" | "carbs" | "fat" | "water" | "train" | "fiber";
export type Family = { tint: string; data: string; ink: string };
export const families: Record<ColorScheme, Record<FamilyKey, Family>> = {
  light: {
    protein: { tint: "#FFE7E8", data: "#D47880", ink: "#76363D" },
    carbs:   { tint: "#FBECD9", data: "#BF8C3E", ink: "#694500" },
    fat:     { tint: "#E0F1FF", data: "#5E9AD8", ink: "#214F7C" },
    water:   { tint: "#D9F4FB", data: "#2FA6C0", ink: "#00586B" },
    train:   { tint: "#F1EAFF", data: "#A086D2", ink: "#554077" },
    fiber:   { tint: "#E3F4E2", data: "#68A86A", ink: "#295A2C" },
  },
  dark: {
    protein: { tint: "#3A2427", data: "#EE98A0", ink: "#FFD3D6" },
    carbs:   { tint: "#372B1B", data: "#E3B36A", ink: "#FBE2BF" },
    fat:     { tint: "#1C2A3A", data: "#88B8EC", ink: "#CFE6FF" },
    water:   { tint: "#14303A", data: "#62C6DC", ink: "#C6F0FA" },
    train:   { tint: "#2B2540", data: "#BCA6EC", ink: "#E6DCFF" },
    fiber:   { tint: "#1E3020", data: "#8CC98D", ink: "#D3F0D2" },
  },
};
```

   This is the one place where hex is allowed, because it is the token file.

3. Add a hook `useColorFamily(key: FamilyKey): Family` (not `useFamily`, which `lib/family` already has) in a new file `lib/ui/useColorFamily.ts`. It reads the current scheme the same way `useColors` does and returns `families[scheme][key]`.

4. Add chart greys to the palette as two new keys: `chartBar` (light `#D6D7DC`, dark `#3B3C43`) and `track` (light `#EEEEEA`, dark `#2A2A30`). Add both to `SemanticColors`.

5. Re-export `families`, `FamilyKey`, `Family` from `lib/ui/tokens.ts`.

6. Update the `routineColors` list (end of `theme.ts`) to use the six family `data` colours.

**What each colour means (never use one for something else):** protein rose, carbs honey, fat blue, water aqua, training lavender, fibre sage. Meal slots reuse them: breakfast = carbs, lunch = fiber, snack = protein, dinner = train.

**Done when:**
- [ ] No component file was edited in this task.
- [ ] The app builds and every screen now shows the neutral background and ink buttons.
- [ ] `useColorFamily` has a test in `lib/ui/useColorFamily.test.ts`, or the pure part (`familyFor(scheme, key)`) is tested.
- [ ] Contrast check: `ink` on `tint` is at least 7:1 for all twelve pairs (a test that computes WCAG contrast is welcome in `lib/ui/`).

---

## F-02 · Plus Jakarta Sans as the only font

**Files:** `package.json`, `lib/ui/fonts.ts`, `components/SplashScreenController.tsx` (read only, it already loads `fontAssets`).

**Do:**

1. Install `@expo-google-fonts/plus-jakarta-sans` with `npx expo install @expo-google-fonts/plus-jakarta-sans`. Commit message must say why: "one font family for the redesign".
2. In `fonts.ts`, replace `fontAssets` with `PlusJakartaSans_500Medium`, `PlusJakartaSans_600SemiBold`, `PlusJakartaSans_700Bold`, `PlusJakartaSans_800ExtraBold`. Keep the Inter and Instrument Serif imports out.
3. `fontFamilyFor(role, weight)` returns the Jakarta family for both roles: weight ≥ 800 → ExtraBold, ≥ 700 → Bold, ≥ 600 → SemiBold, else Medium. Keep the `role` parameter so callers do not break; it no longer changes the family. Italic is not used.
4. Remove `@expo-google-fonts/instrument-serif` and `@expo-google-fonts/inter` from `package.json` only after `grep -r "Inter_\|InstrumentSerif" app components lib` returns nothing.

**Done when:**
- [ ] No text in the app renders in a serif face.
- [ ] `npm run typecheck` passes.

---

## F-03 · Type scale

**File:** `lib/ui/theme.ts` (`typeScale`, `TypeStyle`).

Allow `fontWeight` `"800"` in `TypeStyle`. Set:

| Variant | Size / line height | Weight | Letter spacing | Used for |
| --- | --- | --- | --- | --- |
| display | 54 / 56 | 800 | -2 | the hero number (calories left) |
| title1 | 30 / 36 | 800 | -0.6 | screen titles ("Good evening", "Food") |
| title2 | 22 / 28 | 800 | -0.4 | question titles in onboarding (28/34 via `size="q"`, see F-04) |
| headline | 17 / 22 | 800 | 0 | section headings ("Eaten today") |
| body | 16 / 22 | 500 | 0 | row titles (use weight 600 or 700 for names) |
| subhead | 14 / 20 | 500 | 0 | supporting text |
| caption | 13 / 18 | 500 | 0 | meta lines ("Lunch · 1:30 PM") |
| overline | 11 / 14 | 800 | 1 | small caps labels ("UP NEXT · DINNER") |

Nothing in the app may be smaller than 11 (overline) and only overline may be under 12. Numbers that change use `numeric` (tabular figures) on `Text`.

**Done when:**
- [ ] `Text` and `Title` pick these up with no per-screen overrides.

---

## F-04 · `Title` component

**File:** `components/ui/Title.tsx`.

**Do:** remove the serif default (the `serif`, `italic`, `pill`, `highlight`, `highlightTone`, `pillVariant` props stay accepted but do nothing visible for serif or italic, so callers still compile). Titles are Jakarta 800. Keep `pill` and `highlight` working but they must use a family tint and ink (default family `carbs`) instead of the accent colour.

Add an optional `size?: "screen" | "question"` prop. `screen` = title1 (30/36). `question` = 28/34, used for onboarding and full-screen questions.

**Done when:**
- [ ] Every `Title` in the app renders in Jakarta 800.
- [ ] A grep for `serif` in `components/` shows only the no-op prop.

---

## F-05 · Spacing, radius and shadow

**File:** `lib/ui/theme.ts`.

- `space` stays on the 4/8 grid: `xs 4, sm 8, md 12, lg 16, xl 20, 2xl 24, 3xl 32, 4xl 48`. Note: `xl` changes from 24 to 20 and `2xl`/`3xl` shift. Search for `space.xl`, `space["2xl"]` and `space["3xl"]` and keep their visual size where it matters by switching to the new key with the old value.
- Screen side padding: 20 (`space.xl`). Gap between cards: 12. Gap between sections: 16 to 24. Card padding: 16 or 20.
- `radius`: `xs 6, sm 14 (icon tiles), md 20 (option cards, inputs), lg 26 (cards and main buttons), xl 30 (bottom sheets), full 9999`.
- `shadows.card` (light): `0 1px 2px rgba(20,20,30,0.05), 0 0 0 1px rgba(20,20,30,0.04)`. Dark has no shadow, only a 1px `rgba(255,255,255,0.06)` edge.
- Add `shadows.float` for the capture bar: `0 10px 30px rgba(20,20,30,0.10), 0 0 0 1px rgba(20,20,30,0.05)`; dark: `0 0 0 1px rgba(255,255,255,0.09)`.
- `minTouch` stays 48 on Android.

**Done when:**
- [ ] Cards across the app are 26-radius with the soft shadow.

---

## F-06 · `Surface` (cards)

**File:** `components/ui/Surface.tsx`.

Card = `surface` background, `radius.lg` (26), `shadows.card` in light, hairline edge in dark. Add a `tint?: FamilyKey` prop: when set, the background is that family's `tint`, there is no shadow, and child `Text` should use the family `ink` (pass it down by context or let callers set `color`). Used for macro cards, the weekly suggestion card, the festival card.

**Done when:**
- [ ] `<Surface tint="protein">` renders a pale rose card with no shadow.

---

## F-07 · `Button`

**File:** `components/ui/Button.tsx`.

| Variant | Look |
| --- | --- |
| primary | ink background (`accent`), `onAccent` text, 52 high, radius 26, 16/700 text, full width by default |
| secondary | `fill` background, ink text, 44 high (`size="md"`) or 52 (`size="lg"`), radius 22/26 |
| text | no background, 15/700 ink text, centred (for "Skip for now", "Not now", "Adjust the pace") |
| destructive | `danger` background, white text. Only for delete account. |
| ghost / outline / base | keep working, restyle with the new tokens |

Disabled primary: background `#DCDCD8` light / `#2E2E33` dark, text `textSecondary`. Do not use opacity for the primary disabled state.

Keep the existing press scale (`pressScale` 0.97) and haptics.

**Done when:**
- [ ] The onboarding "Continue", Today "Log it" and Train "Start workout" all match the references.

---

## F-08 · Small controls: `Chip`, `SegmentedControl`, `Switch`, stepper, radio

**Files:** `components/ui/Chip.tsx`, `components/ui/SegmentedControl.tsx`, `components/ui/Switch.tsx`, new `components/ui/Stepper.tsx`, new `components/ui/Choice.tsx`.

- **Chip:** 36 high, radius 18, `surface` + card shadow; selected = ink background, `onAccent` text, no shadow. Optional leading icon (16) and optional trailing meta text in `textSecondary`.
- **SegmentedControl:** track `fill`, radius 22, padding 4; segment 38 high, radius 18; selected segment `surface` with a 1px shadow `0 1px 3px rgba(0,0,0,0.12)`; text 14/700, selected ink, others `textSecondary`.
- **Switch:** 48 × 28 track, on = ink, off = `#DCDCD8` / `#3A3A40`; 22 white thumb.
- **Stepper (new):** pill `fill`, radius 22; − and + are 40 × 40 hit areas (extend to 44 with `hitSlop`); value in the middle, 14/700, min width 30 (wider when it shows units like "1 bowl"). Props: `value`, `label` (string to show), `onDecrement`, `onIncrement`, `min`, `max`, `accessibilityLabel` (for example "Dal tadka amount"). It announces the new value.
- **Choice (new):** the option card used in onboarding and settings. Row: optional leading 44 tile (family tint + icon), title 16/700, optional subtitle 13/500 `textSecondary`, trailing radio (24 circle) or checkbox (24, radius 7). Selected = 2px ink ring around the card (`borderWidth: 2, borderColor: text`) and filled ink radio with a white check. Card radius 20, padding 14 × 16. Props: `title`, `subtitle`, `selected`, `multi`, `family`, `icon`, `onPress`. Role `radio` or `checkbox` with `accessibilityState.checked`.

**Done when:**
- [ ] A test screen (or Storybook-style dev screen if one exists) shows each control in light and dark.

---

## F-09 · Rows and sections

**Files:** `components/ui/ListRow.tsx`, `components/ui/ListSection.tsx`, `components/ui/PressableRow.tsx`.

Row: min height 56, padding 12 × 14, gap 12, divider 1px `border` between rows (not after the last). Title 16/600, subtitle 13/500 `textSecondary`, trailing value 14/500 `textSecondary`, then a 16 chevron in `textTertiary`. Rows live inside one `Surface` card per group.

Add a `FoodRow` in `components/meal/FoodRow.tsx` (new): 44 family tile with icon, name 16/600 (one line, ellipsis), meta 13/500, trailing kcal 16/700 tabular. Used on Today, Food and meal screens.

Section header (`ListSection` title): overline style, `textSecondary`, padding 4 on the left.

---

## F-10 · Icon tile and macro card

**Files:** new `components/ui/IconTile.tsx`, new `components/nutrition/MacroCard.tsx`.

- **IconTile:** square, `size` default 44, radius = 32% of size, background family `tint`, lucide icon in family `ink` at 46% of size. Props: `family`, `icon`, `size`.
- **MacroCard:** family tint card, radius 18, padding 12. Label 12/700, value 18/800 tabular with " / 110 g" in 12/600 at 75% opacity, then a 5-high progress bar (track `rgba(255,255,255,0.75)` light / `rgba(255,255,255,0.08)` dark, fill family `data`). Props: `family`, `label`, `value`, `target`, `unit`. Accessible label: "Protein, 37 of 110 grams".

Three MacroCards sit in a 3-column grid with gap 8.

---

## F-11 · Calorie ring and charts

**Files:** `components/ui/ProgressRing.tsx`, `components/ui/LineChart.tsx`, new `components/ui/BarWeek.tsx`.

- **Ring:** default 92, stroke 9, track `track`, progress `text` (ink), round caps, starts at 12 o'clock. Centre: percent 17/800 and "eaten" 11/600 `textSecondary`.
- **BarWeek (new):** 7 bars with gap 8, radius 8, colour `chartBar`; the one bar passed as `highlightIndex` is ink and shows its value above in 11/800. A day with no data shows a dashed outline. Day letters under the bars, 12/600 `textSecondary`. Optional dashed target line. Accessible: the whole chart is one element with a label like "Calories this week. Wednesday 2,310, 210 over target. Week average 1,980."
- **LineChart:** 2.5 ink line, round joins, last point dot (r 5), optional dashed goal line in `#C4C5CB`. No area fill, no gradient.

---

## F-12 · Sheets, toast with Undo, top bar

**Files:** `components/ui/BottomSheet.tsx`, `components/ui/ModalSheet.tsx`, `components/ui/Toast.tsx`, `components/ui/ModalHeader.tsx`.

- **Sheet:** background `bg`, top radius 30, grab handle 36 × 5 `#D0D0D4`, padding 10 / 18 / 34, shadow `0 -10px 40px rgba(0,0,0,0.12)`. Scrim `rgba(20,20,28,0.35)`.
- **Toast:** ink background, `onAccent` text 15/600, radius 20, padding 14 × 18, sits 16 above the capture bar. Leading check icon. The existing `action` option renders as underlined 15/800 text ("Undo") with a 44 hit area. With an action, it stays 5 s (already in code); it must also stay while a screen reader is focused on it.
- **Top bar for inner screens:** 44 round back button (surface + card shadow, chevron-left 20), centred title 17/800, optional 44 right button. Close (×) instead of back for modals. Put this in `ModalHeader` and use it on every inner screen.

---

## F-13 · Body characters

**Files:** `assets/images/digital_twin/*`, `lib/body/avatars.ts`, `components/body/FilledImage.tsx` (read first).

The 48 character images have been optimised: background removed, plinth removed, same height and framing for all, fading out at the shins, transparent WebP (2.6 MB total vs 9 MB). Ask the repo owner for the folder (it was produced outside the repo). Then:

1. Replace each `goal_<sex>_<band>_<level>.jpg` with `goal_<sex>_<band>_<level>.webp` of the same name stem.
2. Update every `require()` in `lib/body/avatars.ts` from `.jpg` to `.webp`. Keep the `SOURCES` shape and every exported function.
3. Images are transparent now: remove any background colour or rounded frame that `FilledImage` adds behind the figure, so the figure sits directly on the card.
4. Add `components/body/CharacterAvatar.tsx`: a circular crop of the head. Size `d` (default 56). Inside a circle with background `families.train.tint`, render the full image at height `d × 5.2`, horizontally centred, top offset `-d × 0.16`. Accessible label "Your character".

**Done when:**
- [ ] Onboarding body steps show the new characters with no brown backdrop and no plinth.
- [ ] `CharacterAvatar` shows the face fully inside the circle at 40, 56 and 72.

---

## F-14 · Update the written style rules

**Files:** `.agents/skills/healthos-style/SKILL.md`, `AGENTS.md` section 3.

The style rules still describe the old look (serif headers, vibrant pillar accents, dark-first). Rewrite section 3 of `AGENTS.md` and the skill to describe this system: neutral base, ink main action, the six soft families and their meanings, Plus Jakarta Sans only, capture bar above four tabs, characters used sparingly (onboarding, goal, progress, milestones, avatar; never as a mascot on every screen). Keep the rule lists short. Ask the repo owner to review this change before merging, because it changes the rules for every future task.

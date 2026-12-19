---
name: healthos-style
description: Ripe's visual style. Use when building or restyling any Ripe screen or component.
---

# Ripe visual style

The tokens in `lib/ui/theme.ts` (re-exported from `lib/ui/tokens.ts`) are the source of truth. This file says how to use them. Never hard-code a hex value or a spacing number. The pictures to match are in `docs/ui/`.

## Direction

Calm and neutral, so food and progress carry the colour. A warm off-white canvas with white cards in light, near-black with graphite cards in dark. Design both; neither is the default. One ink button says what to do next.

## Colour

- Canvas `bg`, cards `surface`, tracks `track`, inputs and secondary buttons `fill`.
- The main action is ink (`accent` / `onAccent`). One per screen.
- Text: `text` for values, `textSecondary` for labels, `textTertiary` for hints. All reach 4.5:1 on `bg` and `surface`.
- Six soft families, each with one meaning. Get them from `useColorFamily(key)`:

| Family | Means | Meal |
| --- | --- | --- |
| `protein` (rose) | Protein | Snack |
| `carbs` (honey) | Carbs | Breakfast |
| `fat` (blue) | Fat, recovery | |
| `water` (aqua) | Water | |
| `train` (lavender) | Training | Dinner |
| `fiber` (sage) | Fibre, diet | Lunch |

- In a family: `tint` is a background, `data` is bars, dots and rings, `ink` is text and icons on the tint. Never use `data` for text.
- Status (`success`, `warning`, `danger`) is only for status, always with a label or icon too.
- No gradients, no `✦` sparkles, no stock photos.

## Type

Plus Jakarta Sans only. No serif, no italic. `Title` for screen titles and onboarding questions, `Text` with a `typeScale` variant for everything else. At most three type levels in one card.

## Space and shape

- `space` only (4px grid). Screen edge `gutter` (20).
- Radii: cards `lg` (26), tiles and choices `md` (20), sheets `xl` (30), pills and round buttons `full`. Pair with `continuousCurve`.
- `shadowFor("card", scheme)` on cards, `"float"` on floating bars. Tinted cards have no shadow.
- Touch targets at least `minTouch`. Don't nest a control inside another pressable.

## Use these first

`Surface` (with `tint`), `Button`, `Chip`, `Choice`, `SegmentedControl`, `Switch`, `Stepper`, `ListSection` + `ListRow`, `FoodRow`, `IconTile`, `MacroCard`, `ProgressRing`, `BarWeek`, `LineChart`, `ModalSheet`, `ModalHeader`, `Toast` (with Undo).

## Layout

- Four tabs, with the capture bar (type, speak, snap) above them.
- One thing to do next at the top of a screen. Detail is one tap away.
- Each action appears once per screen.
- Undo in a toast, not an "Are you sure?", for anything that can be put back.

## Characters

The user's character appears in onboarding, goal, progress, milestones and as the avatar (`CharacterAvatar`). Never as a mascot on every screen.

## Done when

`npm run typecheck`, `npm run lint` and `npm test` pass, and the screen is checked on the Android device in light and dark (see AGENTS.md §5).

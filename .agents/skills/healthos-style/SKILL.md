---
name: healthos-style
description: Ripe's visual style. Use when building or restyling any Ripe screen or component.
---

# Ripe visual style

The tokens in `lib/ui/theme.ts` (re-exported from `lib/ui/tokens.ts`) are the source of truth. This file says how to use them. Never hard-code a hex value or a spacing number.

## Direction

A dark-first canvas with tonal cards, an editorial serif for screen titles and hero numbers, and Inter for everything read at size. One accent per pillar. Calm and dense with data, never decorative.

## Colour

- Canvas `bg` (Night), cards `surface` (Graphite), raised `surfaceRaised`, tracks and chips `fill`.
- Text: `text` for values, `textSecondary` for labels, `textTertiary` for hints only. All three must reach 4.5:1 on `surface`.
- Pillars: `diet` orange, `workout` pink, `recovery` lilac, `sleep` blue (also hydration). A pillar colour means that pillar and nothing else. Don't reuse it for an unrelated series in the same view.
- Status: `success`, `warning`, `danger` only for status. Never carry status by colour alone; pair it with a label, icon or text.
- No purple/blue gradients, no `✦` sparkles, no stock cutout photos, no mascots beyond compact streak badges.

## Type

`Title` (Instrument Serif) for screen titles and one hero number per card. `Text` (Inter) variants from `typeScale` for everything else. At most three type levels in one card.

## Space and shape

- Spacing from `space` only (4px grid). Screen edge `gutter`. Fixed gaps between cards: `space.lg`.
- Radii from `radius`: cards `lg`, sheets `xl`, rows/buttons `md`, chips `sm`. Pair with `continuousCurve`.
- Touch targets ≥ `minTouch`. Don't nest a control inside another pressable.

## Layout (dashboards)

1. Serif greeting with one highlighted word, then the week strip.
2. One hero card: the daily score and the single most important number (calories left). Detail lives one tap away, not on Home.
3. Actionable cards (next meal, workout, water): one control per task, each appearing once per screen.
4. Lists and trends below.

Floating dark pill `TabBar`. Respect safe-area insets.

## Done when

`npm run typecheck`, `npm run lint` and `npm test` pass, and the screen is checked on the Android device (see AGENTS.md §5).

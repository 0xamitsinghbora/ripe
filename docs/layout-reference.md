---
name: ai-health-coach-app-ui
description: Build the AI Health Coach mobile app UI in Expo React Native. Use when asked to create a AI health coach app UI or a new screen in this visual style.
---

# AI Health Coach app UI

Build this UI in an Expo SDK 58 app with Expo Router and strict TypeScript. Match the spec below rather than inventing a new look. The finished reference lives at https://developermill.com/app-designs/ai-health-coach-app-ui-design

## Visual direction

Cool sage greys with a lime accent, a full-height coach portrait, frosted glass panels and bright category cards.

Keep these signature details:

- Frosted glass recommendations panel
- Segmented ring chart in SVG
- Horizontally scrolling recommendation cards
- Sculpted bottom sheet with an activity histogram

## Set up

```bash
npx expo install expo-blur expo-image react-native-svg @expo-google-fonts/urbanist expo-font
```

## Tokens

| Token      | Hex       |
| ---------- | --------- |
| Lime       | `#D7F26B` |
| Carbon     | `#0E0F0F` |
| Sage       | `#D5DAD8` |
| Coral      | `#F2845C` |
| Periwinkle | `#8FA9F5` |
| Seafoam    | `#9ED9C9` |

- Typefaces: Urbanist
- Common sizes (px): 10, 11, 12, 13, 14, 15, 19, 22
- Common corner radii (px): 3, 10, 14, 22, 28, 40

Define these once and reuse them. Do not add new colours.

## Screens

Build one Expo Router route per screen, in this order:

1. **Coach home**: Greeting, global index card, wellbeing score over the coach portrait, a glass panel of AI recommendations and a pill tab bar.
2. **Global index**: A four-part ring chart with labelled scores above a dark sheet of steps, calories, active minutes and a histogram.

## Build rules

- Design on a 390 × 844 artboard, then scale to the device width so layouts match on every phone.
- Load each custom font weight by its own family name with expo-font. Do not rely on `fontWeight` with custom fonts.
- Draw icons, charts and illustrations with react-native-svg rather than image files or chart libraries.
- Use `Pressable` with an `accessibilityLabel` for every icon-only control, and keep touch targets at 44 px or larger.
- Wire navigation with `router.navigate`, and keep sample data in constants at the top of each file so it is easy to replace.
- Use expo-image for photos, with `contentFit` set explicitly.

## Done when

- Every screen above exists as a route and they link together.
- Colours, type and radii match the tokens exactly.
- `npx tsc --noEmit` and `npx expo lint` both pass.
- Layouts hold up on small and large phones.

---
name: mood-tracker-app-ui
description: Build the Calmo Mood Tracker mobile app UI in Expo React Native. Use when asked to create a mood tracker app UI or a new screen in this visual style.
---

# Calmo Mood Tracker app UI

Build this health app UI in an Expo Router project with TypeScript.

Reference: https://developermill.com/app-designs/mood-tracker-app-ui-design

## Visual direction

Near-black pages with soft purple, orange, blue and pink cards, serif headlines and glossy mood emoji drawn in SVG.

Keep these signature details:

- Glossy mood faces drawn in SVG
- Working 4-7-8 breathing timer with an animated mascot
- Mood calendar with a selectable day
- Floating tab bar that switches screens

## Set up

```bash
npx expo install expo-image expo-linear-gradient react-native-svg @expo-google-fonts/instrument-serif @expo-google-fonts/inter expo-font
```

## Tokens

| Name     | Hex       |
| -------- | --------- |
| Night    | `#1B1B1D` |
| Orange   | `#FF8A2B` |
| Lilac    | `#C3A8FF` |
| Pink     | `#F58AC0` |
| Blue     | `#3B79F2` |
| Graphite | `#2A2A2D` |

- Typefaces: Instrument Serif, Inter
- Text sizes (px): 10, 11, 11.5, 12, 13, 17, 19, 22
- Corner radii (px): 3, 5, 7, 18, 20, 22

Define these once and reuse them. Do not add new colours.

## Screens

1. **Mindful home.** A greeting with highlighted words, a week of mood faces, breath, sleep and stress cards and a daily routine list.
2. **Breath exercise.** A phase and countdown, a dial with a progress arc, an animated mascot, technique cards and play controls.
3. **Mood insight.** A month of mood faces, a monthly summary card with a cloud character and therapy statistics.

## Build rules

- Draw each screen on a 390 × 844 artboard and scale it to the device width.
- Load each custom font weight by family name with expo-font. Do not set fontWeight with custom fonts.
- Draw icons, charts and illustrations with react-native-svg.
- Use Pressable with an accessibilityLabel for controls, with at least a 44px target.
- Navigate with router.navigate and keep sample data as constants at the top of the file.
- Use expo-image with contentFit for photos.

## Done when

- All routes are linked and reachable.
- Colours, type and radii match the tokens above.
- `npx tsc --noEmit` and `npx expo lint` pass.
- The layout holds up on small and large phones.

# UI Overhaul — Session Handoff

Read this first when resuming the UI overhaul in a fresh session. The plan and
per-phase status live in [UI-PLAN.md](UI-PLAN.md); visual references are indexed
in [ui-refs/INDEX.md](ui-refs/INDEX.md).

**State (2026-11-23):** Phases 0–6 done and committed on branch `ui-overhaul`
(baseline `bbf6960` on `main`). **Phase 7 done** (parts 1–3) except owner-dependent items: app icon/splash/store
shots and the final before/after board. See the UI-PLAN Phase 7 status.

---

## Direction (owner decisions — don't re-ask)

- Clean, premium, **Cal AI**-like. Full inspiration from Cal AI (visual language),
  **Hevy** (workout patterns, charts), **Cronometer** (nutrient detail).
- **Monochrome**: no brand accent. `accent` = black (light) / white (dark). Only hues:
  `protein` / `carbs` / `fat` + `success` / `warning` / `danger` (+ `info` for a 2nd series).
- System font (Roboto / SF Pro). Android-first (dev on Windows + Android emulator).
- Owner wants autonomous work, verified by emulator screenshots; owner reviews per phase.

## Design system (use it — no raw values in feature code)

| Need                              | Use                                                                                                                                                                                                                                                                                                        |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ------ | -------- | ---- | ------- | --------------------------------------- |
| Legacy colors                     | Old files use `useThemedStyles(makeStyles)` + `const getColor = useLegacyColor()` so live theme switches work (React Compiler + worklet capture — see UI-PLAN Phase 7 status). Don't add new `getColor` calls.                                                                                             |
| Colors                            | `useColors()` → `color("text")` etc. at **render time** (`lib/ui/getColor.ts`). Legacy names (`foreground`, `primary`, …) are aliases — don't use in new code. Module-scope `StyleSheet` colors freeze to the startup theme → build color styles in render or `useMemo(() => makeStyles(color), [color])`. |
| Spacing / radius / type / springs | `lib/ui/tokens.ts`: `space`, `radius` (sm 8, md 14, lg 22, full), `typeScale`, `spring.snappy/smooth`, `pressScale`                                                                                                                                                                                        |
| Text                              | `<Text variant="display                                                                                                                                                                                                                                                                                    | title1 | title2 | headline | body | subhead | caption" tone="textSecondary" numeric>` |
| Haptics                           | `haptic.selection/light/medium/success/warning()` from `lib/ui/haptics.ts`                                                                                                                                                                                                                                 |
| Motion                            | `AnimatedNumber` / `useCountUp` for changing numbers; `listEntering/listExiting/listLayout` from `lib/ui/motion.ts` on list items                                                                                                                                                                          |
| RTL                               | Wrap directional glyphs in `RTLMirror` (or `Icon flipRTL`). Never put a `transform` style on a lucide icon: it vanishes on Android                                                                                                                                                                         |
| Shadows                           | only `getShadow("floating" \| "overlay")` for things above content                                                                                                                                                                                                                                         |
| Settings lists                    | `SingleSelectSection` (checkmark list), `CountryPicker` in `components/settings/`                                                                                                                                                                                                                          |
| Primitives (`components/ui/`)     | `Surface`, `PressableScale`, `ListSection` + `ListRow`, `Stat`, `ProgressRing`, `MacroBar`, `Icon`, `EmptyState`, `SegmentedControl`, `Button` (haptic built in), `AlertDialog` (controlled `open`/`onOpenChange`; pass `portalHost` + render `<PortalHost name>` inside native `Modal`s), `Skeleton`      |
| Dev gallery                       | `app/app/(settings)/design-system.tsx` → deep link `ripe://app/design-system` (light/dark switch)                                                                                                                                                                                                          |
| Lint guardrails                   | `eslint.config.mjs` warns on hex/rgba literals, tabler/vector-icons, `expo-linear-gradient`                                                                                                                                                                                                                |

## Phase 7 — motion, states, polish (what to do)

Spec: UI-PLAN.md §5 Phase 7. Includes toning down the red-bordered "Workout discarded"
toast, haptics audit, dark-mode + RTL pass, accessibility (font scale 1.3×, 48dp targets,
labels on icon buttons), skeletons/empty states on every async screen.

Charts (Phase 6) for reference: one primitive `components/ui/LineChart.tsx`; cards via
`components/workout/charts/TrendCard.tsx`, full screens via `TrendStatisticsScreen.tsx`,
data windows via `lib/workout/chart/rangeSeries.ts`. Sample data in the design-system gallery.

## Open items carried forward

- Phase 7 owner items: app icon/splash/store shots; before/after board vs `main` baseline.
- i18n: all UI screens use `t()` (~640 keys, all 10 languages; `lib/i18n/translations/*.json`,
  type derived from `en.json`). Non-component code (health standards, archetypes, cuisines,
  meal types, budget tiers) uses the static `t` from `lib/i18n/engine`. Translations are
  machine-quality, so a native-speaker review is still needed. Still English by design (data,
  not UI): exercise catalog names, country/region names + per-country budget descriptions,
  generated meal-plan / workout-plan text (`generateMealPlan.ts`, `generateWorkoutPlan.ts`).
- Run the backend for recognition: `ollama serve` + `cd server && python main.py`, then
  `adb reverse tcp:8000 tcp:8000`. Photo identify takes >45 s on CPU (timeout now 120 s).
- Emulator gallery has a test image `Pictures/flow-test-meal.jpg` (food photo for Gallery chip).

## Emulator workflow (Windows / Git Bash)

```bash
ADB="$LOCALAPPDATA/Android/Sdk/platform-tools/adb.exe"
# Metro (background; kill a stale one on 8081 first: netstat -ano | grep :8081)
npx expo start --port 8081            # run_in_background
# Warm the bundle (cold build ~40 s, dev client times out otherwise)
curl -s -m 280 -o /dev/null "http://localhost:8081/index.ts.bundle?platform=android&dev=true&minify=false"
"$ADB" reverse tcp:8081 tcp:8081
"$ADB" shell am force-stop com.ripe.app
"$ADB" shell am start -a android.intent.action.VIEW -d "ripe://expo-development-client/?url=http%3A%2F%2Flocalhost%3A8081"
# Deep links: ripe://app/design-system, ripe://app/theme, ripe://app/language, ripe://app/nutrients?dayIndex=0
```

Helpers (recreate in the scratchpad): screenshot + 360px preview, and tap.

```bash
# shot.sh <out.png> [wait_s]
sleep "${2:-2}"; "$ADB" exec-out screencap -p > "$1"
python -c "from PIL import Image;import sys;i=Image.open(sys.argv[1]).convert('RGB');i.resize((360,int(i.height*360/i.width))).save(sys.argv[1]+'.view.jpg',quality=70)" "$1"
# tap.sh x y   (full-res 720x1280 coords = 2x the 360px preview)
"$ADB" shell input tap "$1" "$2"
```

Gotchas:

- Screen is 720×1280. Tab bar: Today (105,1160), Diet (228,1160), Workout (345,1160),
  Profile (465,1160), + FAB (628,1156).
- `uiautomator dump` fails (animations) — use screenshots.
- `adb push … /sdcard/…` needs `MSYS_NO_PATHCONV=1` or Git Bash mangles the path.
- `input keyevent 111` (Esc) acts as back → minimizes the workout modal; tap elsewhere instead.
- If `adb devices` is empty but the emulator window is up: `adb kill-server && adb start-server`.
- Fast refresh can close the workout modal; the session persists (resume via the pill).
- Clean up anything you log (meals → ⋮ Delete; workouts → Discard).
- Save progress screenshots to `todo/ui-refs/progress/` (delete `*.view.jpg` before commit).

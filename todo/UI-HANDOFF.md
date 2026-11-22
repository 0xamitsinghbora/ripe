# UI Overhaul — Session Handoff

Read this first when resuming the UI overhaul in a fresh session. The plan and
per-phase status live in [UI-PLAN.md](UI-PLAN.md); visual references are indexed
in [ui-refs/INDEX.md](ui-refs/INDEX.md).

**State (2026-11-22):** Phases 0–5 done and committed on branch `ui-overhaul`
(baseline `bbf6960` on `main`). **Next: Phase 6 — charts.**

---

## Direction (owner decisions — don't re-ask)

- Clean, premium, **Cal AI**-like. Full inspiration from Cal AI (visual language),
  **Hevy** (workout patterns, charts), **Cronometer** (nutrient detail).
- **Monochrome**: no brand accent. `accent` = black (light) / white (dark). Only hues:
  `protein` / `carbs` / `fat` + `success` / `warning` / `danger` (+ `info` for a 2nd series).
- System font (Roboto / SF Pro). Android-first (dev on Windows + Android emulator).
- Owner wants autonomous work, verified by emulator screenshots; owner reviews per phase.

## Design system (use it — no raw values in feature code)

| Need | Use |
|---|---|
| Colors | `useColors()` → `color("text")` etc. at **render time** (`lib/ui/getColor.ts`). Legacy names (`foreground`, `primary`, …) are aliases — don't use in new code. Module-scope `StyleSheet` colors freeze to the startup theme → build color styles in render or `useMemo(() => makeStyles(color), [color])`. |
| Spacing / radius / type / springs | `lib/ui/tokens.ts`: `space`, `radius` (sm 8, md 14, lg 22, full), `typeScale`, `spring.snappy/smooth`, `pressScale` |
| Text | `<Text variant="display|title1|title2|headline|body|subhead|caption" tone="textSecondary" numeric>` |
| Haptics | `haptic.selection/light/medium/success/warning()` from `lib/ui/haptics.ts` |
| Shadows | only `getShadow("floating" \| "overlay")` for things above content |
| Primitives (`components/ui/`) | `Surface`, `PressableScale`, `ListSection` + `ListRow`, `Stat`, `ProgressRing`, `MacroBar`, `Icon`, `EmptyState`, `SegmentedControl`, `Button` (haptic built in), `AlertDialog` (controlled `open`/`onOpenChange`; pass `portalHost` + render `<PortalHost name>` inside native `Modal`s), `Skeleton` |
| Dev gallery | `app/app/(settings)/design-system.tsx` → deep link `flow://app/design-system` (light/dark switch) |
| Lint guardrails | `eslint.config.mjs` warns on hex/rgba literals, tabler/vector-icons, `expo-linear-gradient` |

## Phase 6 — charts (what to do)

Spec: UI-PLAN.md §5 Phase 6. Hevy reference: `ui-refs/hevy/07-exercise-detail.png`,
`08-exercise-detail-2.png`, store shots in `ui-refs/store/hevy-*` (chart screenshots), Cal AI
progress chart in `ui-refs/store/calai-android/04.png` and video frames listed in INDEX.md.

Files:
- `components/workout/ui/Chart.tsx` (506 lines) and `SimpleChart.tsx` (358) — custom Skia
  charts. Used by `app/app/(workout)/statistics/bodyweight.tsx`,
  `components/workout/exercises/bodyweight/BodyweightOverview.tsx`,
  `components/workout/score/ScoreOverview.tsx`, `components/workout/statistics/ScoreStatistics.tsx`.
- `components/weight/WeightPicker.tsx` — Skia text with Inter TTF.
- Screens: `app/app/(workout)/exercise/[id].tsx`, `statistics/*`, `activity.tsx`.

Tasks:
1. Restyle existing Skia charts to tokens first: no gradients (both charts use
   `LinearGradient` fills), hairline grid in `border`, one series color (`text`; macros use
   macro colors), round joins, current-value dot, tabular tooltip text.
2. Replace Skia's Inter font (`useFonts({ Inter: [Inter_400Regular] })` in Chart/SimpleChart,
   TTF `require` in WeightPicker) with `matchFont({ fontFamily: Platform.select({ ios:
   "Helvetica", default: "sans-serif" }), fontSize })`; then remove `@expo-google-fonts/inter`
   from package.json (check nothing else imports it).
3. Interactions: press-and-drag scrubber with value tooltip + `haptic.selection()` per data
   point; range selector (1M / 3M / 1Y / All) via `SegmentedControl`.
4. Only adopt `victory-native` if it's compatible with `@shopify/react-native-skia` 2.2.12 and
   clearly replaces enough code — restyling is the default.
5. Charts must read colors via `useColors()` (theme switch live), 60fps scrubbing on emulator.
6. Then mark Phase 6 status in UI-PLAN.md, commit (end message with
   `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`).

After Phase 6: Phase 7 (motion, states, polish) — includes toning down the red-bordered
"Workout discarded" toast, haptics audit, dark-mode + RTL pass, accessibility.

## Open items carried forward

- CreateRoutineModal restyle; switch Phase-0 lint rules from `warn` to `error`.
- Servings −/+ on whole meals needs a data-model change → **ask owner first**.
- Not yet seen on device: onboarding (redirects once completed — needs data reset; don't
  reset without asking), workout summary card + history cards (need a finished workout,
  which writes history — ask or use a throwaway), meal result with real recognition
  (backend `npm run dev:server` / Ollama not running → "Untitled meal · 0 kcal").
- Emulator gallery has a test image `Pictures/flow-test-meal.jpg` (food photo for Gallery chip).

## Emulator workflow (Windows / Git Bash)

```bash
ADB="$LOCALAPPDATA/Android/Sdk/platform-tools/adb.exe"
# Metro (background; kill a stale one on 8081 first: netstat -ano | grep :8081)
npx expo start --port 8081            # run_in_background
# Warm the bundle (cold build ~40 s, dev client times out otherwise)
curl -s -m 280 -o /dev/null "http://localhost:8081/index.ts.bundle?platform=android&dev=true&minify=false"
"$ADB" reverse tcp:8081 tcp:8081
"$ADB" shell am force-stop com.flow.app
"$ADB" shell am start -a android.intent.action.VIEW -d "flow://expo-development-client/?url=http%3A%2F%2Flocalhost%3A8081"
# Deep links: flow://app/design-system, flow://app/theme, flow://app/language, flow://app/nutrients?dayIndex=0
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

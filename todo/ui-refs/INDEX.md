# UI reference index

Visual references for the UI overhaul (`todo/UI-PLAN.md`). Open the frames
listed for the screen you are working on — don't load whole folders.

- `store/` — official store screenshots (polished hero screens)
  - `calai-android/` (5), `calai-ios/` (4)
  - `hevy-android/` (14), `hevy-ios/` (10)
  - `cronometer-android/` (20), `cronometer-ios/` (9)
- `calai-video/` — frames from a full screen recording of Cal AI on Android
  (onboarding → logging → editing → profile, light and dark).
  `calai-video/sheets/` has labeled contact sheets (16 frames each) for quick scanning.
  Frames with personal data (account picker, payments) were removed.

## Cal AI frame map (`calai-video/fNNN.jpg`)

| Screen / pattern | Frames | Notes |
|---|---|---|
| Welcome + language picker | f003–f012 | Huge headline, black pill CTA, "Sign in" text link |
| Sign-in sheet | f014–f016 | Bottom sheet, outlined Google / Email buttons |
| Onboarding questions | f019–f022 | Thin progress bar at top, back chevron, big title + grey subtitle, Yes/No pills |
| Commitment ("tap and hold") | f023–f024 | Celebration confetti |
| Plan generation loading | f025–f028 | Big % number, checklist ticking |
| Benefits / social proof | f029 | |
| Create account | f032 | |
| Paywall + trial timeline | f033–f041, f051–f058 | Vertical timeline, plan radio cards, black CTA |
| **Home — empty state** | f064–f076 | Week strip, calories card + ring, 3 macro cards, "Recently uploaded" empty card, floating + button bottom-right, pill tab bar |
| Coach marks (tooltips) | f065–f075 | White tooltip with black "Next" pill |
| + menu (action grid) | f074–f075, f112, f237 | 2×2 tiles: Log Exercise, Saved foods, Food Database, Scan Food |
| Scan tips sheet | f078–f086, f247–f251 | Do / Don't, general tips, "Scan now" |
| **Camera** | f087–f110, f220–f246 | Corner-bracket frame, mode chips (Scan Food / Barcode / Food label / Gallery), shutter, flash |
| **Analysing in Home list** | f112–f114, f266 | Thumbnail with % ring, "Separating ingredients…" skeleton lines |
| Log food (search + tabs) | f115–f122, f205–f216 | Tabs All / My meals / My foods / Saved scans, suggestions with + buttons, empty states with illustration + black CTA |
| Food detail (serving) | f215 | Serving chips, calories/macros tiles, "Other nutrition facts" list |
| Badge unlocked | f124–f128 | |
| **Home — with meal** | f129, f151–f154, f196–f213 | Meal row: photo, name, kcal, macro chips, time |
| **Meal result ("Selected food")** | f131–f147, f148–f149, f259–f262 | Photo header, bookmark + time, name, −/+ servings stepper, Calories tile, macro tiles, page dots, Ingredients list, "Fix Results" (outline) + "Done" (black) |
| Fix result (text correction) | f138–f142 | |
| Edit ingredient / edit macro | f146–f147, f260–f261 | Big ring + single numeric field, Revert / Done |
| Health score | f148–f149 | Score ring 3/10 + explanation |
| Streak + badges | f153 | |
| Groups (community) | f155–f172 | Not in scope for Flow |
| Edit name / profile setup | f156–f164, f173–f175 | Single field screens, black Done pill above keyboard |
| **Profile / settings (dark)** | f176–f193 | Grouped list sections with icons, section headers in grey |
| Preferences (dark) | f179 | Rows with toggles |
| Edit nutrition goals | f181–f183 | Ring per macro + value |
| Family plan upsell | f186–f187 | |
| Export report date range | f189–f192 | Selectable option rows |
| **Home — dark mode** | f196–f218, f235–f239, f256–f269 | Reference for our dark palette |
| Share card | f262–f265 | Meal share image with macro rings |

## Hevy (`hevy/`, live captures, light mode)

| File | Screen / pattern |
|---|---|
| 01-workout-tab | Workout tab: "Start Empty Workout" full-width fill button, Routines header, New Routine / Explore buttons, routine cards with blue "Start Routine" |
| 02-home-feed | Home feed (social, not in scope) |
| 03-profile | Profile header (avatar + stat counts), chart empty state, metric pills (Duration / Volume / Reps), 2×2 Dashboard tiles |
| 04-active-workout | **Log Workout**: header with timer + Finish, stat row (Duration / Volume / Sets + body map), exercise block, Rest/Note chips, set table SET · PREVIOUS · KG · REPS · ✓ |
| 05-set-completed | **Completed set row** tinted green, ✓ filled green, next rows prefilled in grey |
| 06-rest-picker | Rest timer bottom sheet with wheel + Done |
| 07/08-exercise-detail | Exercise detail tabs (Summary / History / How to), chart + range picker, metric pills, Personal Records list |
| 09-log-bottom | Add Set, Add Exercise (primary), Settings / Discard Workout |
| 10/11-add-exercise | Exercise picker: search, equipment/muscle filters, rows with thumbnail + muscle, multi-select → "Add 1 exercise" |
| 12-discard-confirm | Destructive confirm dialog |
| 13-statistics | Weekly day strip + body map |
| 14-settings | Grouped settings list with section headers, icons, chevrons |

## Cronometer

Store screenshots only (`store/cronometer-*`) — signup needs email + password
(no Google option), so no live account was created. `cronometer/01-signup-step1`
shows the onboarding style. Use store shots for the diary and nutrient-target
patterns.

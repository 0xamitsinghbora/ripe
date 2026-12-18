# Ripe UI redesign

Mockups for the redesigned app: neutral base, ink for the one main action, soft colours that each mean one thing, one font (Plus Jakarta Sans), and a capture bar above the tabs on every main screen. These are design references, not shipped code.

Live canvas (private to the owner): https://claude.ai/artifact/6buYwj64TZNcKi4Y9nMaU2

To build it, follow the step-by-step roadmap in [roadmap/README.md](roadmap/README.md): one task per screen, in phase order, written to be handed to a coding model one task at a time.

## Screens

Every screen of the app, mapped to the real routes in `app/`. Each screen has a number, a name and one line on the decision behind it.

| File | Covers |
| --- | --- |
| [screens/1-onboarding.png](screens/1-onboarding.png) | 19 screens: welcome, questions in `components/onboarding/planSteps.tsx` order, making the plan, plan reveal, reminders, saving the plan |
| [screens/2-today.png](screens/2-today.png) | 21 screens: Today, logging by text, photo, voice, barcode and by hand, meal and food detail, calories, protein, nutrients, coach, weekly report, progress, log weight |
| [screens/3-food.png](screens/3-food.png) | 15 screens: Food tab, meal plan setup, weekly plan, swap, recipe, cooking mode, craving, recipe import, prep, shopping list, plan nutrition |
| [screens/4-train.png](screens/4-train.png) | 15 screens: Train tab, plan setup, equipment, preview, logging sets, rest, exercise demo, swap, voice sets, workout done, routines, history, progress |
| [screens/5-you.png](screens/5-you.png) | 14 screens: You, targets, goal, measurements, cycle, Health Connect, household, reminders, units, appearance, Pro, account, delete account, offline |
| [screens/6-deeper-details.png](screens/6-deeper-details.png) | 15 moments with numbered notes: future self, milestone, plateau, coming back, pausing, festival week, restaurant menu, gestures, portions, widgets, notification actions, large text, late night, goal reached, camera permission |

## Key moments and look

| File | Covers |
| --- | --- |
| [moments/key-moments-1.png](moments/key-moments-1.png) | The daily loop: typing a meal, photo review, after logging, first day, mid-workout, coach, over-target day, a logged meal |
| [moments/key-moments-2.png](moments/key-moments-2.png) | First week and when things go wrong: onboarding, target reveal, reminders, loading and errors, barcode, You, weekly report, meal plan |
| [look/light-and-dark.png](look/light-and-dark.png) | Today, Food, Train and Progress in light and dark |
| [look/colour-directions.png](look/colour-directions.png) | The four colour directions compared before choosing ink + neutral |

## Design tokens used

| Role | Light | Dark |
| --- | --- | --- |
| Background | `#F6F6F3` | `#111113` |
| Surface | `#FFFFFF` | `#1B1B1F` |
| Fill / line | `#EEEEEA` | `#26262B` |
| Ink (text, main action) | `#17171B` | `#F2F2F4` |
| Secondary text | `#5F6068` | `#A7A8B0` |
| Tertiary text | `#75767E` | `#8C8D95` |

Soft data colours, as tint / data / ink (light). Text on a tint is about 7:1.

| Meaning | Tint | Data | Ink |
| --- | --- | --- | --- |
| Protein | `#FFE7E8` | `#D47880` | `#76363D` |
| Carbs | `#FBECD9` | `#BF8C3E` | `#694500` |
| Fat | `#E0F1FF` | `#5E9AD8` | `#214F7C` |
| Water | `#D9F4FB` | `#2FA6C0` | `#00586B` |
| Training | `#F1EAFF` | `#A086D2` | `#554077` |
| Fibre | `#E3F4E2` | `#68A86A` | `#295A2C` |

Dark mode, as tint / data / ink:

| Meaning | Tint | Data | Ink |
| --- | --- | --- | --- |
| Protein | `#3A2427` | `#EE98A0` | `#FFD3D6` |
| Carbs | `#372B1B` | `#E3B36A` | `#FBE2BF` |
| Fat | `#1C2A3A` | `#88B8EC` | `#CFE6FF` |
| Water | `#14303A` | `#62C6DC` | `#C6F0FA` |
| Training | `#2B2540` | `#BCA6EC` | `#E6DCFF` |
| Fibre | `#1E3020` | `#8CC98D` | `#D3F0D2` |

Charts are grey (`#D6D7DC`) with only the day that matters in ink. No red, no green-for-good, no moral words.

## Characters

The body characters are the app's own `assets/images/digital_twin` set, optimised: background removed, plinth removed, every figure the same height and framing, fading out at the shins, exported as transparent WebP. `source/twin/` holds the 12 used in these mockups.

## Re-rendering

`source/` holds the kit (`kit.css`, `kit.js`) and one file per area. `build.py` writes the HTML next to itself and renders a PNG with Playwright's headless Chromium:

```bash
cd docs/ui/source
python build.py onboarding "Onboarding" "Intro text"
python build.py details "Deeper details" "Intro text" 270   # last arg: extra height for notes
```

The path to `chrome-headless-shell` in `build.py` is machine-specific. The PNG is written beside the script, so copy it into `screens/` when it changes.

`wireframes/` holds the original grey wireframes as canvas files (`.dc.html`). They open in the canvas, not in a plain browser.

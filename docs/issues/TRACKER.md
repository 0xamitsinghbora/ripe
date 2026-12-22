# Ripe Issue Tracker

Central tracker for all E2E and QA issues. Each issue has its own detailed file (`issue-XXXX.md`).

## Snapshot

- **Last updated:** 2026-12-22
- **Source run:** Fresh release APK v1.2.1 (`assembleRelease`, commit `80e8c9b`) on Android emulator `Small_Phone` (`emulator-5554`, API 36 / Android 16, `720×1280`, `320 dpi`, dark mode) against local server `http://192.168.1.32:8000` (Postgres 16, Valkey 8, RustFS S3 healthy, 13,692 FDC + 1,542 Indian foods, 20,595 prebuilt gzipped recipes, `everyonePro: true`), combined with live 21-day API simulations and codebase audits.
- **Crashes:** 0 `ReactNativeJS:E` / `ReactHost` / `AndroidRuntime:E` errors across both full male and female fresh-install runs.
- **Open issues:** **12** (`P0`: 1, `P1`: 6, `P2`: 5)

### Test Personas
- **Male:** Arjun, 28 y/o (`1998`), `165 cm` (`5 ft 5 in`), `82 kg`, waist `94 cm`, `3 or 4 times a week`, `Mostly sitting`, `10 to 24 push-ups`, shape `Soft`, goal `Slim` (`71 kg`, `Steady`), `Non-veg`, `All of India`, `Balanced ₹7,500/mo`. Target `1,993 kcal` (`90 g` protein ramping to `137 g` over 3 weeks). Logged `"2 boiled eggs and 1 bowl poha"` (`413 kcal`), accepted Christmas banking (`−100 kcal`), logged `+250 ml` water, generated 7-day meal plan (`1,982 kcal` / `101 g` protein / `44 g` fibre), generated 4-day workout plan (`Upper A`), inspected `You` tab and `MealNutrients`.
- **Female:** Ananya, 26 y/o (`2000`), `152 cm` (`5 ft 0 in`), `62 kg`, waist `71 cm`, `My health` + `Clearer skin`, `PCOS or PCOD`, `Breakouts` + `Dull skin`, `Once or twice a week`, `On my feet a bit`, `3 to 9 push-ups`, injuries `Knees` + `Lower back`, shape `Average`, goal `Toned` (`52 kg`, `Steady`), `Veg`, `All of India`, `Balanced ₹7,500/mo`. Target `1,511 kcal` (`71 g` protein ramping to `108 g` over 3 weeks, `201 g` carbs, `47 g` fat). Logged `Period · Day 1` (`Heavy`, `Cramps`), changed `Usual cycle length` to `31d`, generated 2-day workout plan (`Full Body A`), inspected `Skin` routine, generated 7-day Veg meal plan (`1,500 kcal`, `76 g` protein, `35 g` fibre, `42 g` fat).

---

## P0 — Data, Math, Safety & Trust Bugs

| ID | Priority | Status | Persona | Issue |
| --- | --- | --- | --- | --- |
| [ISSUE-0064](./issue-0064.md) | P0 | `open` | Both | Week 1 gentle fibre ramp bypassed — male W1 averages `47.9 g/d` (higher than W4's `45.9 g/d`) |

## P1 — Major Male & Female User Issues

| ID | Priority | Status | Persona | Issue |
| --- | --- | --- | --- | --- |
| [ISSUE-0065](./issue-0065.md) | P1 | `open` | Female | `Usual cycle length` stepper is display-only — `CycleNow`, water days, and predictions stay hardcoded to 28d |
| [ISSUE-0066](./issue-0066.md) | P1 | `open` | Both | Day-level calorie adjustments (festival/weekend/craving/pause) desync macros, Food tab target, and MealNutrients % |
| [ISSUE-0067](./issue-0067.md) | P1 | `open` | Both | Coach water nudge says `"250 of 3.3 L so far."` (missing `ml`) and `Log water` button is a no-op |
| [ISSUE-0068](./issue-0068.md) | P1 | `open` | Female | Period Day 1 rest-day `"Train anyway"` hides the lighter workout option |
| [ISSUE-0069](./issue-0069.md) | P1 | `open` | Female | Meal plan under-delivers PCOS/lifestyle 28% fat target (`40.3 g` Veg / `36.9 g` Vegan vs `46–47 g`) |
| [ISSUE-0070](./issue-0070.md) | P1 | `open` | Female | Day 21 check-in returns `low_weigh_ins` with 10 logged weigh-ins alongside an active `planUpdate` |

## P2 — Shared UI, Copy & 21-Day Polish Issues

| ID | Priority | Status | Persona | Issue |
| --- | --- | --- | --- | --- |
| [ISSUE-0071](./issue-0071.md) | P2 | `open` | Both | Cook time mismatch between Food tab (`15 min`) and Recipe screen (`25 min`) |
| [ISSUE-0072](./issue-0072.md) | P2 | `open` | Both | Recipe `ON YOUR PLATE` vs `INGREDIENTS` mismatch & extreme single-food portion scaling (`420 g` sweet potato) |
| [ISSUE-0073](./issue-0073.md) | P2 | `open` | Both | Water mini-card mixes units (`Water, L` header with `250 ml / 3.3` value) |
| [ISSUE-0074](./issue-0074.md) | P2 | `open` | Both | Small-phone (`720×1280`) onboarding footers clip Privacy Policy, Goal chips, PCOS, and default-ON reminder toggles |
| [ISSUE-0075](./issue-0075.md) | P2 | `open` | Both | Copy/default mismatches: Train `60 min` vs `45 min`, Day 1 `9,000 steps`, `5–9` vs `6–9 months`, and invalid enum `200/null` |

---

## Previously Fixed (Verified on This Build)

- **ISSUE-0035 (`054e674`):** Gzipped India recipe library ships and loads cleanly (`20,595 prebuilt recipes`), serving recipe requests in **`5 ms`**.
- **Ruler release crash (`ea80ea0`):** Verified live on both male (`5 ft 5 in`) and female (`5 ft 0 in`) height rulers — zero crashes.
- **Onboarding skin `"None"` trap:** Fixed in `components/onboarding/planSteps.tsx` (`data.skinConcerns !== undefined`).

## Verified Working Well

- Zero JS/native crashes across both complete fresh-install flows (emulator API 36, dark mode).
- Fast backend responses: `POST /v1/analyze/text` (`21 ms`), `POST /v1/nutrition/recalibrate` (`2–15 ms`), `POST /v1/plans/meal` (`1 s`), `POST /v1/plans/meal/recipe` (`5 ms` from library), `POST /v1/plans/workout` (`10 ms`).
- Sex-specific gating verified: `Cycle` hidden for males / shown for females (`Day 1`); `PCOS`, `pregnant`, `breastfeeding` shown only for females; sex-specific push-up bands; `Face photo` chip shown for skin goal; `Skin` AM/PM product-type routine renders clearly with dermatologist warning.
- Dietary filters strictly honored across 7-day simulations: `0` meat/egg hits in `vegetarian`, `0` animal/dairy hits in `vegan`, `0` onion/garlic/root-veg hits in `jain`.
- Maternal clinical restraint verified: `pregnant` (`+300 ml` water) and `breastfeeding` (`+700 ml` water) disable cuts/banking and advise consulting a doctor.
- Adaptive TDEE Day 14 & Day 21 calibration verified for male persona (`2620 → 2507` `-113 kcal`, `2503 → 2453` `-49 kcal`, clamped within `±150 kcal/week`).
- Day 0–21 protein ramp progression verified (`90 → 128 → 126 → 136 g` male; `71 → 99 → 104 → 108 g` female).

## Status Legend

- `open` — confirmed, not yet fixed
- `in_progress` — actively being worked on
- `fixed` — merged & verified on device/tests
- `wontfix` — intentional behavior / deferred

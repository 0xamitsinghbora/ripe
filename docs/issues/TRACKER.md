# Ripe Issue Tracker

Central tracker for all E2E and QA issues. Each issue has its own detailed file (`issue-XXXX.md`).

## Snapshot

- **Last updated:** 2026-12-22
- **Source run:** Release APK v1.2.1 (`assembleRelease`, commit `a59eeb6`, `RIPE_API_URL=http://192.168.1.32:8000`, `257,288,899` bytes, built `2026-12-22 17:59:14`) installed and run end-to-end on the `Small_Phone` Android 36 emulator (`emulator-5554`, `720×1280 @ 320dpi`, Dark & Light Mode) against live local server `http://127.0.0.1:8000` (Docker Postgres 16, Valkey 8, RustFS S3 healthy; `13,692` FDC + `1,542` Indian foods, `20,595` prebuilt recipes, Gemini `gemini-3.5-flash-lite`, `everyonePro: true`).
- **Open issues:** **0** (`P0`: 0, `P1`: 0, `P2`: 0) · **By design / deferred:** **2** (`wontfix`)

### Test Personas
- **Male:** Arjun, 28 y/o (`1998-06-15`), `165 cm` (`1.65 m`), `82 kg`, waist `94 cm`, `moderately_active`, `desk`, beginner, `lose` (`71 kg`, `0.5 kg/wk`), `none` (non-veg), `indian`, `₹7,500/mo`. Target `2,079 kcal` (`94 g` protein ramping to `142 g`, `311 g` carbs, `51 g` fat, fibre `21–58 g` ramping to `29–58 g`). Plus edge cases: bulk (`24yo 1.78m 68kg`), senior (`65yo`), teen (`16yo`), obese (`115kg`), lean (`58kg`), `vegetarian`, `vegan`, `jain`, `eggetarian`, shoulder/lower-back injuries, Christmas Dec 25 banking.
- **Female:** Ananya, 26 y/o (`2000-04-10`), `152 cm` (`1.52 m`), `62 kg`, waist `71 cm`, `lightly_active`, `on_feet`, beginner, `lose` (`52 kg`, `0.4 kg/wk`), `vegetarian`, `indian`, `₹7,500/mo`, `PCOS`, skin `acne` + `dull`, injuries `knee_pain` + `lower_back_injury`, `31d` usual cycle (started `2026-12-22`, `heavy` flow, `cramps` + `bloating`). Target `1,614 kcal` (`71 g` protein ramping to `108 g`, `220 g` carbs, `50 g` fat / 28%, fibre `17–52 g` ramping to `26–52 g`). Plus edge cases: `pregnant`, `breastfeeding`, `perimenopause` (`48yo`), `menopause` (`56yo`), tiny (`1.45m 45kg`), `vegan`, `jain`, masked vs unmasked period water days.

---

## P0 — Data, Math, Safety & Trust Bugs

| ID | Priority | Status | Persona | Issue |
| --- | --- | --- | --- | --- |

## P1 — Major Male & Female User Issues

| ID | Priority | Status | Persona | Issue |
| --- | --- | --- | --- | --- |

## P2 — Shared UI, Copy & 21-Day Polish Issues

| ID | Priority | Status | Persona | Issue |
| --- | --- | --- | --- | --- |

---

## Deferred / By Design (`wontfix`)

| ID | Priority | Status | Persona | Issue |
| --- | --- | --- | --- | --- |
| [ISSUE-0093](./issue-0093.md) | P3 | wontfix | Female | Daily calorie, macro, hydration, and iron targets do not dynamically shift by cycle phase (follicular/ovulation/luteal) — only life-stage targets change |
| [ISSUE-0094](./issue-0094.md) | P3 | wontfix | Female | No fertility/ovulation prediction or multi-cycle calendar view |

---

## Previously Fixed (Verified on This Run)

- **ISSUE-0035 (`054e674`):** Gzipped India recipe library ships and loads cleanly (`20,595` prebuilt recipes), serving library hits in `1–8 ms`.
- **ISSUE-0063 (`e58c248`):** Knee & lower-back injury filtering works cleanly on both male (`shoulder_impingement` + `lower_back_injury`) and female (`knee_pain` + `lower_back_injury`) workout plans.
- **ISSUE-0065 (`a461552`):** `usualCycleDays = 31` drives cycle phase, headline, water-day flags, and period-day checks cleanly across Days 0–32.
- **ISSUE-0068 (`d988e4f`):** Heavy flow + cramps gentler session reduces volume cleanly (`14 → 9` sets).

## Verified Working Well

- Fresh release APK v1.2.1 (`a59eeb6`) builds cleanly (`BUILD SUCCESSFUL` in `2m 55s`).
- Sex-specific gating verified: `canLogPeriod` and `periodDayOf` return `false`/`null` for males and `true`/active for cycling females; `cycleConcern` flags `absent`, `irregular`, and `postmenopausal`.
- Maternal safety verified: `pregnant` and `breastfeeding` switch goal to `maintain`, disable weekend banking (`bank = 0`), preserve maintenance floor (`2,023 kcal`), swap salicylic/benzoyl peroxide for azelaic acid in `skinRoutine`, and coach refers pregnancy cutting questions to an OB/dietitian.
- Skin routine conflict rules verified: `sensitive` strips all actives across AM/PM; `acne` + `dull` uses niacinamide AM + BHA/BPO PM (azelaic when pregnant).
- Dietary filters verified: zero meat/fish/egg leaks in `vegetarian`, `vegan`, `jain` (including verifying Jain `Soya Keema` recipe contains zero onion/garlic/root veg); zero meat/fish leaks in `eggetarian`.
- Christmas Dec 25 festival banking verified in local time (`+05:30`): Dec 22 `−100`, Dec 23 `−100`, Dec 24 `−100`, Dec 25 `+300` (net `0`).
- Senior (`65yo`) deficit capped properly (`2,450 → 2,157 kcal`, `293 kcal` deficit ≤ 300).
- Workout progression (`increase_reps` `42.5 kg × 11`) and voice workout parsing (`4/5` deterministic in `5–19 ms`, `5/5` including model fallback) work well.
- Feasibility endpoint accurately flags tight budgets (`₹2,500/mo` for `150 g` protein → suggests `₹114/day` or `117 g` protein).
- Meal swap (`more_protein`) returns 3 higher-protein alternatives (`35.2 / 37.4 / 38.3 g P` vs `27.5 g P`).
- Complete-protein `aminoAcidScore` = `1.0` across all audited male & female meal plans, calorie averages within `−5%` to `+2%` of target, and costs realistic (`₹4,233–₹6,430/mo`).

## Status Legend

- `open` — confirmed, not yet fixed
- `in_progress` — actively being worked on
- `fixed` — merged & verified on device/tests
- `wontfix` — intentional behavior / deferred

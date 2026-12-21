# Ripe Issue Tracker

Central tracker for all E2E and QA issues. Each issue has its own detailed file (`issue-XXXX.md`).

## Snapshot

- **Last updated:** 2026-12-21
- **Source run:** Fresh release APK v1.2.1 (`assembleRelease`) on physical Android device `irobpz7tjj4dtkw4` (Redmi Note 11 Pro+ / `21091116UI`, Android 13, `1080×2400`, dark mode) against local server `http://192.168.1.32:8000` (Postgres, Valkey, RustFS S3 healthy, `everyonePro: true`), combined with live 21-day API simulations and codebase audits.
- **Branch:** `fix/e2e-onboarding-blockers` (`ea80ea0` fixes the `RULER_LABEL_HALF` / `RULER_LABEL_FADE` release crash and `OnboardingSkin` `"None"` trap).
- **Crashes (post-fix `ea80ea0`):** 0 `ReactNativeJS:E` / `ReactHost` / `AndroidRuntime:E` errors across both full male and female fresh-install runs.
- **Open issues:** **32** (`P0`: 11, `P1`: 17, `P2`: 4)

### Test Personas
- **Male:** Arjun, 28 y/o (`1998`), `165 cm`, `82 kg`, waist `91 → 94 cm`, `3 or 4 times a week`, `Mostly sitting`, `10 to 24 push-ups`, shape `Soft`, goal `Slim` (`70 kg`, `Steady`), `Non-veg`, `All of India`, `Balanced ₹7,500/mo`. Logged `"2 boiled eggs and 1 bowl poha"` (`413 kcal`), `+250 ml` water, generated 7-day meal plan (`1,966 kcal`).
- **Female:** Ananya, 26 y/o (`2000`), `152 cm`, `62 kg`, waist `71 cm`, `My health` + `Clearer skin`, `PCOS or PCOD`, `Breakouts` + `Dull skin`, `Once or twice a week`, `On my feet a bit`, `3 to 9 push-ups`, shape `Average`, goal `Toned` (`52 kg`, `Steady`), `Veg`, `All of India`, `Balanced ₹7,500/mo`. Logged `Period · Day 1` (`Medium`, `Cramps`), `"2 idli and 1 bowl sambar"` (`345 kcal`), generated `Full Body A` workout plan and opened `Full Body A (lighter)` (`25 min`).

---

## P0 — Data, Math, Safety & Trust Bugs

| ID | Priority | Status | Persona | Issue |
| --- | --- | --- | --- | --- |
| [ISSUE-0031](./issue-0031.md) | P0 | `open` | Both (heavier F / PCOS) | `computeMacroTargets` floors fat against raw body weight instead of `referenceWeight` (32–67 g carbs) |
| [ISSUE-0032](./issue-0032.md) | P0 | `open` | Both | Warmup sets pollute Double Progression & trigger false `-7.5%` load trims |
| [ISSUE-0033](./issue-0033.md) | P0 | `open` | Both (F beginners) | Bodyweight exercises prescribed `+2.5 kg` / `+1.5 kg` after 2 sessions at top reps |
| [ISSUE-0034](./issue-0034.md) | P0 | `open` | Both | Isolation lifts treated as primary compounds by fatigue deload trigger |
| [ISSUE-0035](./issue-0035.md) | P0 | `open` | Both (India free tier) | `india-recipes.json` missing (0 prebuilt recipes) & background enrichment burns AI quota |
| [ISSUE-0036](./issue-0036.md) | P0 | `open` | Both | Offline meal plan fallback violates allergies, fasting rules, and diet changes |
| [ISSUE-0037](./issue-0037.md) | P0 | `open` | Both (Vegan + Jain) | Household shared-pot diet picks `"vegan"` over `"jain"` |
| [ISSUE-0038](./issue-0038.md) | P0 | `open` | Both | Double-counted `"eaten"` plan meals & Undo never reverts food memory |
| [ISSUE-0039](./issue-0039.md) | P0 | `open` | Both | `PlateauCards` bypasses safety calorie floors & permanently overwrites targets |
| [ISSUE-0040](./issue-0040.md) | P0 | `open` | Both | Cached entitlement expiry leaves `quota` reporting Paid limits (10/day) |
| [ISSUE-0041](./issue-0041.md) | P0 | `open` | Both (`cycle_log` F) | Cloud sync omits key user data & account switch leaks local state |

## P1 — Major Male & Female User Issues

| ID | Priority | Status | Persona | Issue |
| --- | --- | --- | --- | --- |
| [ISSUE-0042](./issue-0042.md) | P1 | `open` | Both (metric / F) | `OnboardingWaist` `cm` stepper jumps `+3 cm` (+1 in), auto-saves guess, adds `+1.5 in`, lacks a11y labels |
| [ISSUE-0043](./issue-0043.md) | P1 | `open` | Both | Switching sex in `OnboardingSex` leaves stale sex-specific answers |
| [ISSUE-0044](./issue-0044.md) | P1 | `open` | Both (South Indian) | `"2 idli and 1 bowl sambar"` logs as `Idli · 1.5 pcs` & `Vitamin D · 348 IU (58%)` |
| [ISSUE-0045](./issue-0045.md) | P1 | `open` | Both (PCOS 21d) | `"Lock in your goal date"` fires Day 3 while cold start holds until Day 14 (21 w/ PCOS) |
| [ISSUE-0046](./issue-0046.md) | P1 | `open` | Female | `cycleWaterActive` extends TDEE hold to Day 21 & creates conflicting `trendWeight` |
| [ISSUE-0047](./issue-0047.md) | P1 | `open` | Both | Coming-back `"usual"` fill breaks weekly report & pollutes adaptive TDEE |
| [ISSUE-0048](./issue-0048.md) | P1 | `open` | Both (India free tier) | India free AI quota resets at UTC midnight (5:30 AM IST) instead of local day |
| [ISSUE-0049](./issue-0049.md) | P1 | `open` | Both | Shopping list ticks never reset for Week 2 or Week 3 on the same plan |
| [ISSUE-0050](./issue-0050.md) | P1 | `open` | Both (Tier-1) | `trialReminder` hardcodes `"Your free week ends in 2 days"` on 14-day trials |
| [ISSUE-0051](./issue-0051.md) | P1 | `open` | Both (F water shifts) | Milestones & weekly report weight change use raw weigh-ins instead of trend weight |
| [ISSUE-0052](./issue-0052.md) | P1 | `open` | Both | `spreadExtraCalories` ignores `weekendBanking` when trimming craving calories |
| [ISSUE-0053](./issue-0053.md) | P1 | `open` | Both | `liftTrendNote` ignores rep progression on weighted lifts |
| [ISSUE-0054](./issue-0054.md) | P1 | `open` | Both (F beginners) | Progression dumbbell steps (`+1.5 kg` / `0.5 kg`) mismatch app increments |
| [ISSUE-0055](./issue-0055.md) | P1 | `open` | Female | Lighter period workout strips all progressive overload targets |
| [ISSUE-0056](./issue-0056.md) | P1 | `open` | Female | Cycle settings ignored by `usePlateau`, coach period nudge, and `periodDayOf` |
| [ISSUE-0057](./issue-0057.md) | P1 | `open` | Female (PCOS/irreg.) | `LogPeriodSheet` Undo deletes edited entries; missing edit, >30d history, & cycle length |
| [ISSUE-0058](./issue-0058.md) | P1 | `open` | Both (F Skin/Tape) | Free users locked out of saved `skinConcerns` & `TapeSheet` requires online API |

## P2 — Shared UI, Copy & 21-Day Polish Issues

| ID | Priority | Status | Persona | Issue |
| --- | --- | --- | --- | --- |
| [ISSUE-0059](./issue-0059.md) | P2 | `open` | Male | `Today` (`1,576 left`) vs `Food` (`1,553 left`) mismatch & Male W1 protein shortfall (`-12 g/day`) |
| [ISSUE-0060](./issue-0060.md) | P2 | `open` | Both | Hydration target applies `+15%` globally with no cap/floor & ignores rollover |
| [ISSUE-0061](./issue-0061.md) | P2 | `open` | Both | 21-day schedule, notification, pause, and math edge cases |
| [ISSUE-0062](./issue-0062.md) | P2 | `open` | Both (cycle/skin F) | 21-day cycle/skin depth gaps & minor live UI polish |

---

## Fixed on Current Branch (`fix/e2e-onboarding-blockers`, `ea80ea0`)

- **P0 — `RULER_LABEL_HALF` / `RULER_LABEL_FADE` release crash:** Inlined literal defaults (`30`, `12`) in `lib/ui/ruler.ts`; live-verified male (`5 ft 5 in`) and female (`5 ft 0 in`) rulers with zero crashes.
- **P1 — `OnboardingSkin` `"None"` trap:** Updated `completed` to `data.skinConcerns !== undefined` in `components/onboarding/planSteps.tsx`; live-verified tapping `None` advances cleanly to Height.

## Verified Working Well

- Zero crashes across both full first-time runs after `ea80ea0`.
- Fast backend responses: `POST /v1/analyze/text` (`8–21ms`), `POST /v1/nutrition/recalibrate` (`8–15ms`), `POST /v1/plans/workout` (`7–13ms`), `POST /v1/plans/meal` (`1.29s`).
- Sex-specific flows work where wired: `Cycle` hidden for males / visible for females (`Day 1`); `PCOS`, `pregnant`, `breastfeeding` only for females; sex-specific push-up bands; `Period · Day 1` quick-log pill + **`Full Body A (lighter)`** (`25 min`); water target scales (`3.3 L` male vs `2.5 L` female); `Veg` filter strictly honored (`0` meat/egg hits); liquid milk avoided for acne skin profile; `computeBmr` / US Navy tape formula / 3-week adaptation ramp implemented properly.

## Status Legend

- `open` — confirmed, not yet fixed
- `in_progress` — actively being worked on
- `fixed` — merged & verified on device/tests
- `wontfix` — intentional behavior / deferred

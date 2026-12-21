# Ripe Issue Tracker

Central tracker for all E2E and QA issues. Each issue has its own detailed file (`issue-XXXX.md`).

## Snapshot

- **Last updated:** 2026-12-21
- **Source run:** Fresh release APK v1.2.1 (`assembleRelease`) on physical Android device `irobpz7tjj4dtkw4` (Android 13, `1080×2400`, dark mode) against local server `http://192.168.1.32:8000` (Postgres, Valkey, RustFS S3 healthy, `everyonePro: true`).
- **Crashes:** 0 `ReactNativeJS:E` / `AndroidRuntime:E` errors across both full male and female first-time user runs.
- **Open issues:** **30** (`P0`: 4, `P1`: 14, `P2`: 12)

### Test Personas
- **Male:** 28 y/o (`1998`), `165 cm`, `82 kg`, waist `34 in`, `3 or 4 times a week`, `Mostly sitting`, `10 to 24 push-ups`, shape `Soft`, goal `Slim` (`75 kg`, `Steady`), `Non-veg`, `All of India`, `Balanced ₹7,500/mo`. Logged `"2 boiled eggs and 1 bowl poha"`.
- **Female:** 26 y/o (`2000`), `152 cm`, `62 kg`, waist `27 in`, `My health` + `Clearer skin`, `PCOS or PCOD`, `Breakouts` + `Dull skin`, `Once or twice a week`, `On my feet a bit`, `3 to 9 push-ups`, shape `Average`, goal `Toned` (`56 kg`, `Steady`), `Veg`, `All of India`, `Balanced ₹7,500/mo`. Logged `Period · Day 1` (Medium, Cramps) and `"2 idli and 1 bowl sambar"`.

---

## P0 — Data, Math & Trust Bugs

| ID | Priority | Status | Persona | Issue |
| --- | --- | --- | --- | --- |
| [ISSUE-0001](./issue-0001.md) | P0 | `open` | Both (found on Male) | Poha logs 767 kcal / 35 g fat for 250 g (local Indian Food DB) |
| [ISSUE-0002](./issue-0002.md) | P0 | `open` | Both | Onboarding waist measurement is dropped / overwritten on Profile & Measurements |
| [ISSUE-0003](./issue-0003.md) | P0 | `open` | Both | Meal plan misses daily targets silently and Food day header doesn't reconcile with meal sums |
| [ISSUE-0004](./issue-0004.md) | P0 | `open` | Both | Weight-delta, weekly rate, and goal-date inconsistencies across Goal, Plan Reveal, Profile & Progress |

## P1 — Major Male & Female User Issues

| ID | Priority | Status | Persona | Issue |
| --- | --- | --- | --- | --- |
| [ISSUE-0005](./issue-0005.md) | P1 | `open` | Male | Height ruler clips "7 ft" label on the right edge ("7 f") |
| [ISSUE-0006](./issue-0006.md) | P1 | `open` | Male | Bizarre meal combo & budget-tier mismatch in generated non-veg meal plan |
| [ISSUE-0007](./issue-0007.md) | P1 | `open` | Male | Unrealistic "Slim" body-image preview for male user |
| [ISSUE-0008](./issue-0008.md) | P1 | `open` | Male (all beginners) | Active workout does not clarify per-dumbbell vs total weight |
| [ISSUE-0009](./issue-0009.md) | P1 | `open` | Both (found on Male) | `Add measurements` sheet disables `Save` despite highlighted values and contradicts onboarding waist guidance |
| [ISSUE-0010](./issue-0010.md) | P1 | `open` | Male (non-skin users) | `Face & skin` / `Face photo` appear prominently even when user did not opt into skin goals |
| [ISSUE-0011](./issue-0011.md) | P1 | `open` | Female | PCOS and Skin selections are not reflected in macros, pace options, or Plan Reveal |
| [ISSUE-0012](./issue-0012.md) | P1 | `open` | Female | Onboarding exercise frequency (`Once or twice a week`) is ignored everywhere |
| [ISSUE-0013](./issue-0013.md) | P1 | `open` | Female | `"Time to weigh in"` Coach note fires on Period Day 1 and right after onboarding |
| [ISSUE-0014](./issue-0014.md) | P1 | `open` | Female | Cycle screen UX & PCOS awareness gaps |
| [ISSUE-0015](./issue-0015.md) | P1 | `open` | Female | Unrealistic "Toned" body-image preview for female user |
| [ISSUE-0016](./issue-0016.md) | P1 | `open` | Female | Female waist & push-up onboarding steps lack context |
| [ISSUE-0017](./issue-0017.md) | P1 | `open` | Female (any Skin user) | Skin settings screen pushes the personalized routine below the fold |
| [ISSUE-0018](./issue-0018.md) | P1 | `open` | Female | Safety screen uses identical square checkboxes for different selection behaviors |

## P2 — Shared UI, Copy & Performance Issues

| ID | Priority | Status | Persona | Issue |
| --- | --- | --- | --- | --- |
| [ISSUE-0019](./issue-0019.md) | P2 | `open` | Both | `Terms of UsePrivacy Policy` touch with zero spacing on Save Account screen |
| [ISSUE-0020](./issue-0020.md) | P2 | `open` | Both | Christmas banner swallows the entire Food tab above the fold |
| [ISSUE-0021](./issue-0021.md) | P2 | `open` | Both | Day-1 weigh-in prompts contradict onboarding weight entry and each other |
| [ISSUE-0022](./issue-0022.md) | P2 | `open` | Both | Push-ups counter displays `0` while `Continue` is disabled |
| [ISSUE-0023](./issue-0023.md) | P2 | `open` | Both | Unit & handy-measure inconsistencies on Waist and Poha item detail |
| [ISSUE-0024](./issue-0024.md) | P2 | `open` | Both (Android) | Android copy says `"Connect Health"` instead of `"Health Connect"` |
| [ISSUE-0025](./issue-0025.md) | P2 | `open` | Both | Capture bar truncates meal text while typing, shows noisy Coach chip, and hardcodes `72 kg` placeholder |
| [ISSUE-0026](./issue-0026.md) | P2 | `open` | Both | Reminders preview timestamp contradicts toggle copy & heavy dark-mode switches |
| [ISSUE-0027](./issue-0027.md) | P2 | `open` | Both | Meal plan wizard copy & missing bottom scroll fades above sticky footers |
| [ISSUE-0028](./issue-0028.md) | P2 | `open` | Female (any Skin user) | Skin onboarding offers three ways to leave without selecting anything |
| [ISSUE-0029](./issue-0029.md) | P2 | `open` | Both | Minor visual polish, alignment, and clipping items |
| [ISSUE-0030](./issue-0030.md) | P2 | `open` | Both (Backend / App) | `GET /health` takes 316–423 ms on local LAN and is polled repeatedly |

---

## Verified Working Well

- Zero crashes across both full first-time runs, including incoming-call interruption recovery on Android.
- Fast backend responses: `POST /v1/analyze/text` (`7–38ms`), `POST /v1/plans/workout` (`4–12ms`), `POST /v1/plans/meal` (`1–2s`).
- Sex-specific flows work where wired: `Cycle` hidden for males / visible for females; `PCOS`, `pregnant`, `breastfeeding` only for females; sex-specific push-up bands; `Period · Day 1` quick-log pill + **`Upper A (lighter)`** (`25 min`, halved sets); water target scales (`3.3 L` male vs `2.5 L` female); `Veg` filter strictly honored; consent copy matches `You → Account, data and help` verbatim.

## Status Legend

- `open` — confirmed, not yet fixed
- `in_progress` — actively being worked on
- `fixed` — merged & verified on device/tests
- `wontfix` — intentional behavior / deferred

# Ripe

Nutrition + training (HealthOS) app for Android and iOS. Expo (SDK 54) / React Native 0.81 / expo-router app with a Node API server in `server/` (Hono + Drizzle/Postgres + Gemini). The two share code **only** via `shared/`.

---

## 1. Architecture & Directory Map

| Path                    | What                                                                                                                | Strict Rule                                                                      |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `app/`                  | expo-router screens. Real screens live in `app/app/(group)/`; `app/onboarding/` is the first-run flow               | Screens stay thin: compose components + hooks, zero business logic               |
| `components/<feature>/` | Feature-specific UI (`home`, `diet`, `meal`, `mealPlan`, `workout`, `onboarding`, …)                                | Check `components/ui/` first before creating any new Button, Sheet, Card, or Row |
| `components/ui/`        | Shared, reusable UI primitives                                                                                      | Extend existing primitives; never create parallel one-off components             |
| `lib/<feature>/`        | App logic, hooks, and stores per feature                                                                            | **No JSX.** Every pure function gets a sibling `*.test.ts`                       |
| `lib/db/repositories/`  | Local persistence (MMKV via `lib/storage/mmkv.ts`)                                                                  | All local reads/writes go through a repository—never touch MMKV directly from UI |
| `lib/api/client.ts`     | The only HTTP client to the server                                                                                  | Never use raw `fetch` to hit the API                                             |
| `lib/ui/`               | Theme tokens, colors, fonts, motion, haptics (`tokens.ts`, `theme.ts`, `fonts.ts`)                                  | Always use tokens; never hard-code hex colors or magic spacing numbers           |
| `context/`              | React contexts (`OnboardingContext`, `ThemeContext`, `WorkoutSessionContext`)                                       | Keep context lean; put derived logic in `lib/`                                   |
| `shared/`               | Pure TS shared by **both** app and server: domain types, `api.ts` (HTTP contract), planning engines, nutrition math | **No React, no React Native, no Node APIs.** See `shared/AGENTS.md`              |
| `server/`               | API server (separate npm project, own `node_modules` & `tsconfig`). See `server/AGENTS.md`                          | Metro blocks it; the app must **never** import from `server/`                    |
| `.maestro/`             | E2E flows                                                                                                           | Keep selectors synced with `screenTestId`                                        |
| `docs/issues/`          | Issue tracker (`TRACKER.md`) and individual issues (`issue-XXXX.md`)                                                | Always log and track issues here—never create a root `issues/` folder            |
| `docs/testing/`         | Testing docs, reports, and E2E artifacts (`docs/testing/e2e-artifacts/`)                                            | Always place testing docs and artifacts under `docs/testing/`                    |

Import alias: `@/` = repo root (e.g., `@/lib/meal/mealTypes`, `@/shared/api`).

---

## 2. Engineering Workflow (Plan → Build → Verify)

1. **Scope before editing:** Use Grep/Glob by feature name to locate existing code. Read only the files you will touch. Extend existing hooks, repositories, and UI primitives before adding new ones.
2. **Layer order:** For full-stack or multi-layer features, build bottom-up so every step typechecks:
   `shared/` (types & contract) → `server/` (API & DB) → `lib/` (hooks, repos, logic + unit tests) → `components/` & `app/` (UI).
3. **One feature = one folder:** Keep feature code colocated across layers (`components/x`, `lib/x`, `shared/x`). Never create `utils2`, `helpers`, or `misc` dumping grounds.
4. **File & dependency discipline:**
   - Split any new file approaching ~400 lines.
   - Never add a new npm dependency without stating a clear reason in the commit.
   - Never swallow errors silently or add mock/fallback data that hides real API/DB failures.
5. **Definition of Done:** A task is **not** complete until `npm run typecheck`, `npm run lint`, and relevant unit tests pass with zero errors.

---

## 3. UI & Design System

Visual style, layout and information hierarchy are defined in `.agents/skills/healthos-style/SKILL.md`; tokens live in `lib/ui/theme.ts`.

- **Aesthetic:** Calm and neutral in both light and dark: white (or graphite) rounded cards on a quiet canvas, with soft colour only where it means something. Plus Jakarta Sans is the only font; no serif, no italic.
- **Main action:** One ink button (`accent`) per screen says what to do next.
- **Color discipline:** Six soft families (`protein`, `carbs`, `fat`, `water`, `train`, `fiber`), each with one meaning, through `useColorFamily`. Never hard-code hex values, never use gradients, and never add `✦` AI sparkles.
- **Layout hierarchy:** A capture bar (type, speak, snap) sits above four tabs. Lead each screen with the one thing to do next; detail is one tap away.
- **Characters:** The user's character appears in onboarding, goal, progress, milestones and as the avatar. Never as a mascot on every screen, and no stock photos.
- **Spacing & primitives:** Follow the 4px grid, the card radii in `lib/ui/tokens.ts`, and native safe-area insets. Always upgrade and reuse `lib/ui/` and `components/ui/`—never create parallel theme files.
- **Refactor scope:** Refactor one screen or feature folder at a time. Preserve all existing hooks, state, and business logic when updating UI.

---

## 4. Commands & Quality Gates

```bash
npm run typecheck             # app + server tsc
npm run lint                  # ESLint
npm test                      # app + shared unit tests (lib/**, shared/**)
npm run check:quick           # typecheck + lint + app tests (~1.5 min; runs on git push)
npm run check                 # everything incl. server tests (~3.5 min) — required before merging
npm --prefix server run dev   # local API server on :8000
npm run android               # build & run on connected local Android device
npm run e2e:flow -- <id>      # Maestro E2E flow (needs npm run e2e:server + RIPE_E2E=1 build)
```

## 5. Local Android Verification

- **Never** use Expo cloud builds/emulators (EAS Simulator, `@expo/agent-cli`, or `smoke` commands). Local Android emulators and physical Android devices over ADB are allowed.
- After UI changes, run `npm run typecheck` and `npm run lint`, then verify on the connected local Android device or local emulator:
- If ADB is attached (`adb devices`), capture a screenshot with `adb exec-out screencap -p > /tmp/screen.png` and inspect it for text contrast on colored cards, safe-area clipping, and spacing alignment.
- If no device is attached over ADB, report the check results and let the user verify visually on their device.

---

## 6. Testing & Reliability

- Every pure function in `lib/` or `shared/` gets a sibling `*.test.ts` (node test runner via `tsx --test`).
- Test edge cases: empty states, zero/missing nutrition values, offline MMKV reads, and unit conversions (`lib/units/`).
- Do not break existing tests or weaken assertions to make a check pass.
- **Issues:** Track all bugs and performance bottlenecks in `docs/issues/TRACKER.md` with individual files at `docs/issues/issue-XXXX.md`.
- **Testing & artifacts:** Store testing docs, benchmark reports, and E2E artifacts under `docs/testing/` (E2E outputs live in `docs/testing/e2e-artifacts/`).

---

## 7. Context Hygiene (Working Without Bloat)

- **Never read these** (generated, binary, or massive):
  `node_modules/`, `android/`, `ios/`, `package-lock.json`, `server/fdc-data/`, `server/data/`, `server/scripts/india-foods/sources/*.csv`, `server/test/fixtures/`, `assets/images/`, `.maestro/baselines/`.
- Prefer targeted Grep/Glob searches over reading large directories or unrelated files.

---

## 8. Git Workflow

Full guide: `docs/WORKFLOW.md`.

1. Start from fresh `main`: `git switch main && git switch -c feat/<short-name>` (or `fix/`, `chore/`, `refactor/`, `docs/`, `test/`).
2. Make small, atomic commits that typecheck and pass tests at each step.
3. Use Conventional Commits (enforced by `.githooks/commit-msg`):
   `feat(meal): add barcode retry`, `refactor(home): adopt bento card layout`, `fix(server): ...` (scope = feature folder name).
4. Run `npm run check` until green before merging back to `main` (merge with `--no-ff`).
5. Never commit `.env`, keystores, or build outputs. Never commit straight to `main`.

Hooks are enabled via `npm install` (`prepare` sets `core.hooksPath=.githooks`).

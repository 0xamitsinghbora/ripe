# Ripe

Nutrition + training app for Android and iOS. Expo (SDK 54) / React Native 0.81 / expo-router app, with a
Node API server in `server/` (Hono + Drizzle/Postgres + Gemini). The two share code only via `shared/`.

## Map — where things live

| Path                    | What                                                                                                              | Rule                                                                                          |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `app/`                  | expo-router screens. Real screens are under `app/app/(group)/`; `app/onboarding/` is the first-run flow           | Screens stay thin: compose components + hooks, no business logic                              |
| `components/<feature>/` | UI per feature (`meal`, `mealPlan`, `workout`, `onboarding`, …)                                                   | Generic primitives go in `components/ui/` — check there before writing a new Button/Sheet/Row |
| `lib/<feature>/`        | App logic, hooks, stores per feature. Pure functions get a sibling `*.test.ts`                                    | No JSX here                                                                                   |
| `lib/db/repositories/`  | Local persistence (MMKV, `lib/storage/mmkv.ts`)                                                                   | All reads/writes go through a repository                                                      |
| `lib/api/client.ts`     | The only HTTP client to the server                                                                                |                                                                                               |
| `lib/ui/`               | Theme tokens, colors, fonts, motion, haptics                                                                      | Use tokens, never hard-coded colors                                                           |
| `context/`              | React contexts (onboarding, theme, workout session)                                                               |                                                                                               |
| `shared/`               | Pure TS used by **both** app and server: domain types, `api.ts` (HTTP contract), planning engines, nutrition math | No React, no React Native, no Node APIs. See `shared/AGENTS.md`                               |
| `server/`               | API server, separate npm project (own `node_modules`, own tsconfig). See `server/AGENTS.md`                       | Metro blocks it; the app must never import from `server/`                                     |
| `.maestro/`             | E2E flows                                                                                                         |                                                                                               |

Import alias: `@/` = repo root (e.g. `@/lib/meal/mealTypes`, `@/shared/api`).

## Commands

```bash
npm run typecheck        # app + server tsc
npm run lint
npm test                 # app + shared unit tests (lib/**, shared/**)
npm run check:quick      # typecheck + lint + app tests  (~1.5 min; runs on git push)
npm run check            # everything incl. server tests (~3.5 min) — run before merging
npm --prefix server run dev   # API on :8000
npm run android          # dev build on device/emulator
npm run e2e:flow -- <id>  # run Maestro flows (needs npm run e2e:server and a RIPE_E2E=1 build; see docs/WORKFLOW.md)
```

## Working without bloat (for Claude and humans)

- **Don't read these**, they're generated or huge: `node_modules/`, `android/`, `ios/`, `package-lock.json`,
  `server/fdc-data/`, `server/data/`, `server/scripts/india-foods/sources/*.csv`, `server/test/fixtures/`, `assets/images/`.
  `.claude/settings.json` denies them. Also skip `.maestro/baselines/` (screenshot PNGs).
- Find code with Grep/Glob by feature name first; read only the files you'll touch.
- One feature = one folder in each layer (`components/x`, `lib/x`, maybe `shared/x`). Don't create
  `utils2`, `helpers`, or `misc` dumping grounds; put code next to the feature that owns it.
- Extend before you add: search for an existing hook/component/repository first.
- New file > ~400 lines → split it. No new dependency without a reason stated in the commit.
- Every pure function in `lib/` or `shared/` gets a `*.test.ts` next to it (node test runner via `tsx --test`).

## Git workflow — every feature, step by step

Full guide: `docs/WORKFLOW.md`. Short version:

1. Start from fresh `main`: `git switch main && git switch -c feat/<short-name>` (or `fix/`, `chore/`, `refactor/`, `docs/`, `test/`).
2. Work in small steps. Each step = one commit that typechecks and has its tests:
   types/contract (`shared/`) → server → app logic (`lib/`) → UI (`components/`, `app/`).
3. Commit messages are Conventional Commits, enforced by `.githooks/commit-msg`:
   `feat(meal): add barcode retry`, `fix(server): ...`. Scope = feature folder name.
4. `npm run check` green before merging back to `main` (merge with `--no-ff` so each feature stays one visible unit).
5. Never commit `.env`, keystores, or build output. Never commit straight to `main`.

Hooks are enabled by `npm install` (`prepare` script sets `core.hooksPath=.githooks`).

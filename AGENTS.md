# Ripe

Local-first nutrition + training (HealthOS) app for Android and iOS. Expo (SDK 54) / React Native 0.81.5 / `expo-router` v6 app with a Hono + Drizzle/PostgreSQL + Valkey + Cloudflare R2 + Gemini API server in `server/`. App and server share code **only** through `shared/`.

**Start here:** Browse [`docs/INDEX.md`](docs/INDEX.md) for the full map and load only the `docs/context/<domain>.md` files relevant to your task. (`CLAUDE.md` imports this file.)

---

## 1. Architecture Boundaries

| Path | Role | Strict Rule |
| --- | --- | --- |
| `app/` | `expo-router` screens (`app/app/(group)/`, `app/onboarding/`) | Thin screens: compose components + hooks, zero business logic |
| `components/<feature>/` | Feature UI | Reuse `components/ui/` first; never create parallel one-off primitives |
| `lib/<feature>/` | App logic, hooks, stores | **No JSX.** Every pure function gets a sibling `*.test.ts` |
| `lib/db/repositories/` | Local persistence (MMKV via `lib/storage/mmkv.ts`) | Never call MMKV directly from UI |
| `lib/api/client.ts` | Sole HTTP client to `server/` | Never use raw `fetch` against the API |
| `lib/ui/` | Design tokens (`theme.ts`, `tokens.ts`, `fonts.ts`) | Never hard-code hex colors, `rgb()`, raw radii, or raw font sizes |
| `context/` | React contexts | Keep lean; derive logic in `lib/` |
| `shared/` | Pure TS shared by app & server (`api.ts`, `domain.ts`, engines) | **No React, RN, Expo, or Node APIs.** See [`shared/AGENTS.md`](shared/AGENTS.md) |
| `server/` | Node 22 ESM API (separate `package.json`, `node_modules`, `tsconfig`) | App must **never** import from `server/`. See [`server/AGENTS.md`](server/AGENTS.md) |
| `.maestro/`, `evals/` | E2E flows & live Gemini evals | Sync selectors with `screenTestId`; never fake LLM evals |
| `docs/issues/`, `docs/testing/` | Issue tracker & testing reports/artifacts | Always store issues in `docs/issues/`, testing artifacts in `docs/testing/` |

Import alias: `@/` = repo root.

---

## 2. Mandatory 7-Step Workflow

Every non-trivial change follows this loop (templates in `docs/templates/`):

**1. Get Requirements → 2. Design HLD → 3. Design LLD → 4. Implement → 5. Test → 6. Feedback → 7. Repeat**

- **Before coding:** Draft/update Requirements (with **Human Validation** sign-off), HLD, and LLD.
- **Layer order (bottom-up):** `shared/` → `server/` → `lib/` (+ `*.test.ts`) → `components/` & `app/`.
- **Branching & PRs:** Always work on a short-lived branch (`feat/`, `fix/`, `refactor/`, `chore/`, `docs/`, `test/`). See [`CONTRIBUTING.md`](CONTRIBUTING.md), [`.ai/GIT_WORKFLOW.md`](.ai/GIT_WORKFLOW.md), and [`docs/WORKFLOW.md`](docs/WORKFLOW.md).

### Starting Your First Feature or Issue
1. Branch from fresh `main` (`feat/<short-name>` or `fix/<short-name>`) and check/log `ISSUE-XXXX` in `docs/issues/TRACKER.md`.
2. Copy `docs/templates/{requirements,hld,lld}.md` into `docs/specs/<feature>/` and stop for **Human Validation** sign-off on `requirements.md` before coding.
3. Implement bottom-up (`shared/` → `server/` → `lib/` → `components/` & `app/`) in atomic Conventional Commits.
4. Run `npm run verify` (plus `npm run eval:llm -- --save` / `npm run eval:photos` if AI changed, and local ADB screenshot check if UI changed).
5. Open a PR using `.github/pull_request_template.md`, wait for CI + security + human review, merge `--no-ff`, and update `docs/context/PROJECT_STATE.md`.

Full walkthrough: [`CONTRIBUTING.md`](CONTRIBUTING.md).

---

## 3. Commands & Quality Gates

```bash
npm run typecheck             # app + server tsc --noEmit
npm run lint                  # ESLint (strictTypeChecked + React Compiler + UI token guardrails)
npm test                      # app + shared + scripts/e2e unit tests (tsx --test)
npm run check:quick           # typecheck + lint + app tests (runs on git push)
npm run check                 # full suite incl. server tests (required before merging)
npm run verify                # unified verification gate (wraps scripts/verify.sh / check)
npm run db:up                 # start local Postgres (docker compose)
npm run stack:up              # start local Postgres + Valkey + RustFS S3
npm --prefix server run dev   # local API server on :8000
npm run android               # build & run on connected local Android device/emulator
npm run e2e:server            # scripted AI API server (no secrets) for Maestro
npm run e2e:flow -- <id>      # run one Maestro flow (needs RIPE_E2E=1 build)
npm --prefix server run eval:photos  # live Gemini weighed-plate photo eval
```

---

## 4. Scoped Context (Load On Demand)

- **UI & Design System:** [`docs/context/frontend.md`](docs/context/frontend.md) + `.agents/skills/healthos-style/SKILL.md`
- **Auth & Sessions:** [`docs/context/auth.md`](docs/context/auth.md)
- **Database, Valkey, R2 & MMKV:** [`docs/context/database.md`](docs/context/database.md)
- **HTTP API & Contracts:** [`docs/context/api.md`](docs/context/api.md)
- **Gemini AI, Prompts & Evals:** [`docs/context/ai.md`](docs/context/ai.md)
- **Infra, Dev/Prod Pipelines & EAS:** [`docs/context/infra.md`](docs/context/infra.md)
- **Living State & Open Risks:** [`docs/context/PROJECT_STATE.md`](docs/context/PROJECT_STATE.md)
- **Agent Harness, Roles & Security:** [`.ai/HARNESS.md`](.ai/HARNESS.md) · [`.ai/SECURITY.md`](.ai/SECURITY.md)

---

## 5. Non-Negotiable Guardrails

- **No silent breakage:** Never swallow errors, weaken assertions, or invent mock/fallback data that hides real API/DB failures.
- **No blind dependencies:** Never add an npm dependency without stating clear justification and getting approval.
- **Local-only Android verification:** **Never** use Expo cloud builds/emulators (EAS Simulator, `@expo/agent-cli`, or `smoke`). Use local Android emulators or physical devices over ADB (`adb exec-out screencap -p > /tmp/screen.png`).
- **Environment safety (2-track setup):**
  - **Development:** Everything local — Docker (`postgres`, `valkey`, RustFS `s3` with `ripe-photos`, `ripe-ota`, `ripe-progress`), local Android emulator over ADB, and `EVERYONE_PRO=true` (all Pro features enabled, no payment setup).
  - **Production:** Coolify on Hetzner VPS + Cloudflare R2 (`S3_BUCKET`, `S3_OTA_BUCKET`, `S3_PROGRESS_BUCKET`) + payments configured, with `AUTH_REQUIRED=true`, `EVERYONE_PRO=false`, and `RUN_MIGRATIONS_ON_BOOT=false`.
  - Never run destructive migrations, secret changes, or prod deploys autonomously (see [`.ai/SECURITY.md`](.ai/SECURITY.md)), and never block local dev tasks on prod R2/Coolify/payment setup.
- **UI discipline:** Plus Jakarta Sans only, one ink `accent` CTA per screen, six semantic families via `useColorFamily`, no hard-coded colors, no gradients, no `✦` AI sparkles. Full rules in [`docs/context/frontend.md`](docs/context/frontend.md).
- **Context hygiene — NEVER read:** `node_modules/`, `android/`, `ios/`, `package-lock.json`, `server/fdc-data/`, `server/data/`, `server/scripts/india-foods/sources/*.csv`, `server/test/fixtures/`, `assets/images/`, `.maestro/baselines/`, `.env`, `server/.env`, `server/keys.env`.
- **File size:** Split any new file approaching ~400 lines. Keep one feature = one folder across layers.
- **Definition of Done:** A task is complete only when `npm run typecheck`, `npm run lint`, and relevant unit/integration tests pass with zero errors (plus live Gemini evals when AI prompts/models change, and local ADB screenshot inspection when UI changes).

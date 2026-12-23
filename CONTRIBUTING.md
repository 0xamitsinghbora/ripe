# Contributing to Ripe

Every feature and non-trivial bug fix follows the **7-step spec-driven loop** so both humans and AI agents (Claude in VS Code, Antigravity IDE) work from validated specs and verified code.

Start with [`docs/INDEX.md`](docs/INDEX.md) to find the exact domain docs, schemas, and scripts for your area.

---

## Starting Your First Feature or Issue

### 1. Create a Branch & Pick the Issue
```bash
git switch main && git pull
git switch -c feat/<short-name>   # or fix/, refactor/, perf/, docs/, test/, chore/
```
Check [`docs/issues/TRACKER.md`](docs/issues/TRACKER.md) for existing bugs (`ISSUE-XXXX`), or log a new one under `docs/issues/issue-XXXX.md`.

### 2. Draft & Validate Specs (Steps 1–3)
Copy the templates into a feature folder before writing application code:
```bash
mkdir -p docs/specs/<feature>
cp docs/templates/requirements.md docs/specs/<feature>/requirements.md
cp docs/templates/hld.md          docs/specs/<feature>/hld.md
cp docs/templates/lld.md          docs/specs/<feature>/lld.md
```
1. **Requirements** (`requirements.md`): FRs, NFRs (100k MAU targets), business constraints, security checklist, success metrics — **stop and complete the Human Validation sign-off**.
2. **HLD** (`hld.md`): Component boundaries, online/offline data flow, scaling/cost impact, dev vs. prod pipeline impact, ADRs.
3. **LLD** (`lld.md`): Exact file list, `shared/api.ts` + Zod + Drizzle + MMKV contracts, deterministic-first AI design, error/edge cases, acceptance criteria mapped to test files.

*(Trivial typo/doc/one-line bug fixes may skip full HLD/LLD — link the issue in the PR instead.)*

### 3. Implement Bottom-Up (Step 4)
Make small, atomic [Conventional Commits](docs/WORKFLOW.md) (`feat(scope): summary`, <= 72 chars) in layer order so every commit typechecks:
1. `shared/` — pure TS types, HTTP contract (`shared/api.ts`), rules/math + `*.test.ts`
2. `server/` — Drizzle schema & migration (`db:generate`), Zod schemas, routes, services + `server/test/*.test.ts`
3. `lib/` — hooks, API methods in `lib/api/client.ts`, MMKV repos in `lib/db/repositories/` + `*.test.ts`
4. `components/` & `app/` — thin screens reusing `components/ui/` and `lib/ui/` tokens (+ `screenTestId` / Maestro flow for new routes)

### 4. Test & Evaluate (Step 5)
- **Fast local gate** (also runs on `git push`): `npm run check:quick`
- **Full gate** (requires local Postgres via `npm run db:up`): `npm run verify` *(or `./scripts/verify.sh`)*
- **UI changes:** Verify on a **local** Android emulator or USB device over ADB (`adb exec-out screencap -p > /tmp/screen.png`). Never use Expo cloud builds/emulators.
- **AI / prompt / model changes:** Run live Gemini evals (never mocked):
  - Non-photo LLM suite: `npm run eval:llm -- --save`
  - Meal photo suite: `npm run eval:photos`

### 5. Feedback, Review & PR (Step 6)
- Push your branch and open a PR using [`.github/pull_request_template.md`](.github/pull_request_template.md).
- Link `requirements.md`, `hld.md`, `lld.md`, and `ISSUE-XXXX`.
- Confirm `.github/workflows/ci.yml` and `.github/workflows/security.yml` pass.
- Complete security checklist ([`.ai/SECURITY.md`](.ai/SECURITY.md)) and get human approval before merging.

### 6. Merge & Update State (Step 7)
- Merge with `--no-ff` to preserve the feature as one unit in history, then delete the branch.
- Update [`docs/context/PROJECT_STATE.md`](docs/context/PROJECT_STATE.md) and [`docs/issues/TRACKER.md`](docs/issues/TRACKER.md) for any architectural shift, new risk, or resolved issue.

---

## Local Environment Setup
```bash
npm install                   # installs app deps and enables .githooks/
npm --prefix server install   # installs server deps
npm run stack:up              # starts local Postgres + Valkey + RustFS S3
npm --prefix server run dev   # starts local API server on :8000
npm run android               # builds/runs on local Android device or emulator
```
Copy `.env.example` → `.env` and `server/.env.example` → `server/.env`. Never commit `.env`, `server/.env`, `server/keys.env`, or keystores (`pre-commit` enforces this).

## Key Rules
- **Dev vs. prod:** `EVERYONE_PRO=true` is **dev only**; prod runs Coolify + Hetzner VPS + Cloudflare R2 with `AUTH_REQUIRED=true` and `EVERYONE_PRO=false`.
- **No blind dependencies** or silent error swallowing/fallback mocks.
- **Agent rules & roles:** See [`AGENTS.md`](AGENTS.md), [`.ai/HARNESS.md`](.ai/HARNESS.md), and [`.ai/roles/`](.ai/roles/).

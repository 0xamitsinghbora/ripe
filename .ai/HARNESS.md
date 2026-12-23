# Agent Harness & Execution Rules (`.ai/HARNESS.md`)

Operational contract for running single-agent or multi-agent workflows (Claude in VS Code, Antigravity IDE) reliably inside Ripe.

---

## 1. Execution Model: 7-Step Loop

Every feature or non-trivial bug fix moves through these gates in order:

1. **Get Requirements** (`planner` → `docs/templates/requirements.md`) → **Mandatory Human Validation**
2. **Design HLD** (`planner` → `docs/templates/hld.md`) → Human check for architectural changes
3. **Design LLD** (`planner` → `docs/templates/lld.md`) → Exact file plan, schemas, acceptance criteria
4. **Implement** (`backend` / `database` / `frontend`, strictly bottom-up: `shared/` → `server/` → `lib/` → `components/` & `app/`)
5. **Test & Eval** (`tester` → `npm run verify` + targeted Maestro flow + live Gemini eval if AI changed)
6. **Feedback & Review** (`security-reviewer` + human PR review; inspect ADB screenshot if UI changed)
7. **Repeat** (update `docs/context/PROJECT_STATE.md` and `docs/issues/TRACKER.md`)

### Context Isolation Rule (Multi-Agent / Sub-Agents)
Split work into non-overlapping file ownership slices so parallel sessions never fight over the same files:
- **Planner:** `docs/` only
- **Database:** `server/src/db/`, `server/drizzle/`, `lib/db/repositories/`
- **Backend:** `shared/`, `server/src/` (outside `db/` unless coordinated)
- **Frontend:** `app/`, `components/`, `context/`, `lib/` (outside `db/repositories/`)
- **Tester:** `**/*.test.ts`, `server/test/`, `.maestro/`, `evals/`
- **Security Reviewer:** **read-only** across the repo (outputs findings report only)

---

## 2. Allowed Tools & Terminal Commands

### Safe to Run Autonomously
- Read/search tools (excluding denied paths in `.claudeignore` and `.claude/settings.json`).
- Quality checks: `npm run typecheck`, `npm run lint`, `npm test`, `npm run check:quick`, `npm run check`, `npm run verify`, `npm --prefix server run tsc`, `npm --prefix server test`.
- Local Docker dev stack: `npm run db:up`, `npm run stack:up`, `npm run db:down`, `npm run stack:down`.
- Local DB migration generation/dev apply: `npm --prefix server run db:generate`, `npm --prefix server run db:migrate` (local dev DB **only**).
- Local Android verification: `adb devices`, `adb exec-out screencap -p > /tmp/screen.png`, `npm run e2e:plan`, `npm run e2e:flow -- <id>`.
- Live Gemini evals (when `GEMINI_API_KEY` is configured locally and user approved spend / AI changes): `npx tsx evals/run.ts`, `npm --prefix server run eval:photos`.
- Read-only git: `git status`, `git diff`, `git log`, `git branch`, `git show`.

### Forbidden Without Explicit Human Approval
See [`.ai/SECURITY.md`](SECURITY.md) for the complete gate list:
- Pushing/merging straight to `main` or force-pushing (`git push --force`).
- Skipping git hooks (`--no-verify`, `SKIP_CHECKS=1`).
- Using Expo cloud builds/emulators (`EAS Simulator`, `@expo/agent-cli`, `smoke`).
- Installing new npm dependencies (`npm install <pkg>`).
- Production deploys, Coolify/VPS/R2 changes, destructive DB migrations, reading/editing secrets (`.env`, `server/.env`, `server/keys.env`).

---

## 3. Standard Edit → Verify → Fix Loop

For each layer commit:
1. **Scope:** Read `docs/INDEX.md` + only the relevant `docs/context/*.md` and target files.
2. **Edit minimally:** Change only files listed in the LLD file plan. Keep diffs small and avoid refactoring unrelated code.
3. **Verify immediately:**
   - Pure/shared/app edit: `npm run check:quick` (or targeted `npx tsx --test <file>` during iteration, then `check:quick`).
   - Server/DB edit: `npm --prefix server run tsc && npm --prefix server test`.
   - Prompt/model edit: `npx tsx evals/run.ts` (and/or `npm --prefix server run eval:photos`).
   - UI edit: `npm run typecheck && npm run lint` + local ADB screenshot check if attached.
4. **Fix root causes:** Never silence errors with `any`, `@ts-ignore`, weakened assertions, empty `catch`, or fake fallback data.

---

## 4. Error-Recovery & Escalation Policy

- **Max automated retries:** **3 attempts** on the same failing check, test, or build error.
- **On each retry:** Read the full error output, form a distinct hypothesis, and apply a targeted fix. Never repeat the same edit.
- **Stop and escalate to a human immediately if:**
  - The same failure persists after 3 attempts.
  - Fixing it would require changing `shared/api.ts` outside the LLD, adding a dependency, weakening a test/lint rule, running a destructive migration, or touching secrets/prod.
  - You discover a pre-existing bug unrelated to your scope (log it in `docs/issues/TRACKER.md` instead of silently expanding scope).
  - Live Gemini evals fail due to missing `GEMINI_API_KEY`, billing quota exhaustion, or network failure (never fake or skip the eval and claim it passed).
- **Escalation report format:** State (1) exact failing command, (2) root-cause hypothesis, (3) 3 attempts tried, (4) options with recommendation.

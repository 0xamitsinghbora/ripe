# Agent Git & Branch Workflow (`.ai/GIT_WORKFLOW.md`)

Extends [`docs/WORKFLOW.md`](../docs/WORKFLOW.md) with spec-driven context handoff and PR gating for AI agents.

---

## 1. Branch Naming

Always branch from fresh `main` (never commit directly to `main`):

| Prefix | Use | Example |
| --- | --- | --- |
| `feat/` | New user-facing feature | `feat/fasting-timer` |
| `fix/` | Bug fix (include `ISSUE-XXXX` in body) | `fix/meal-barcode-retry` |
| `refactor/` | Behavior-preserving cleanup | `refactor/meal-engine-split` |
| `perf/` | Performance / token-cost optimization | `perf/photo-prefix-cache` |
| `docs/` | Specs, HLD/LLD, context updates | `docs/fasting-specs` |
| `test/` | Unit, integration, E2E, eval coverage | `test/auth-idor-matrix` |
| `chore/` | Tooling, CI, hooks, agent config | `chore/ai-ready-foundation` |

---

## 2. Carrying Context Across Branches & Sessions

1. **Spec commits travel with the branch:** Store feature specs under `docs/specs/<feature>/` (`requirements.md`, `hld.md`, `lld.md`) — copied from `docs/templates/`.
2. **Bottom-up atomic commits** (each commit must typecheck and carry its tests):
   1. `docs(<scope>): add req, hld, and lld` *(human-validated before code)*
   2. `feat(shared): ...` *(contract/types in `shared/` first)*
   3. `feat(server): ...` *(schema/migration + route + tests)*
   4. `feat(<feature>): ...` *(client `lib/` logic + MMKV repo + tests)*
   5. `feat(<feature>): ...` *(thin `components/` & `app/` UI + Maestro flow if new route)*
   6. `docs(context): update PROJECT_STATE.md` *(before merge)*
3. **Conventional Commits** (enforced by `.githooks/commit-msg`):
   `<type>(<scope>): <imperative summary, <= 72 chars>`
   Types: `feat fix refactor perf test docs chore build ci style revert`.

---

## 3. Git Hooks (`.githooks/`)

Enabled via `npm install` (`prepare` sets `core.hooksPath=.githooks`):
- `commit-msg`: Enforces Conventional Commits format.
- `pre-commit`: Blocks `.env`, `keys.env`, `.env.keys`, keystores, certs, keys, dumps, and files > 5 MB.
- `pre-push`: Runs `npm run check:quick`. **Agents must never pass `--no-verify` or `SKIP_CHECKS=1`.**

---

## 4. Pull Request & Merge Gate

1. Push the feature branch and open a PR using [`.github/pull_request_template.md`](../.github/pull_request_template.md).
2. Confirm automated CI checks pass (`.github/workflows/ci.yml` + `.github/workflows/security.yml`).
3. **Human approval is mandatory** before merging to `main` (merge with `--no-ff` to preserve the feature as one history unit, then delete the branch).
4. Remember **Dev vs. Prod**: merging to `main` must not assume `EVERYONE_PRO=true` or auto-deploy to production Coolify/Hetzner without explicit release approval.

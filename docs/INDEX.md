# Knowledge Index (`docs/INDEX.md`)

Single structured map of Ripe's documentation, scoped context, schemas, agent harness, testing, and evals. **Inspect this file first** before grepping broadly across the repo.

---

## 1. Entrypoints & Governance
- [`AGENTS.md`](../AGENTS.md) — Root agent entrypoint (`CLAUDE.md` imports `@AGENTS.md`)
- [`CONTRIBUTING.md`](../CONTRIBUTING.md) — First feature/issue walkthrough (7-step loop, setup, PR & merge gates)
- [`server/AGENTS.md`](../server/AGENTS.md) — Scoped rules for `server/`
- [`shared/AGENTS.md`](../shared/AGENTS.md) — Scoped rules for `shared/`
- [`.ai/HARNESS.md`](../.ai/HARNESS.md) — Allowed tools, edit → verify → fix loop, retry/escalation policy
- [`.ai/GIT_WORKFLOW.md`](../.ai/GIT_WORKFLOW.md) — Branching, context handoff, PR checklist
- [`.ai/SECURITY.md`](../.ai/SECURITY.md) — Env isolation, secret/SAST gates, human approval gates, prompt-injection rules
- [`docs/WORKFLOW.md`](./WORKFLOW.md) — Repository feature workflow & Maestro guide

## 2. Spec-Driven Templates (7-Step Loop)
1. [`docs/templates/requirements.md`](./templates/requirements.md) — FR/NFR, constraints, security, metrics, **Human Validation** gate
2. [`docs/templates/hld.md`](./templates/hld.md) — Architecture, boundaries, data flow, scaling (100k MAU), ADRs
3. [`docs/templates/lld.md`](./templates/lld.md) — File plan, API/Zod/DB/MMKV contracts, edge cases, acceptance criteria

## 3. Architecture Baselines
- [`docs/architecture/HLD.md`](./architecture/HLD.md) — **Current** baseline architecture (Coolify + Hetzner VPS + Cloudflare R2 + 100k MAU SLOs)
- [`docs/architecture/schemas-and-contracts.md`](./architecture/schemas-and-contracts.md) — **Current** 17 Drizzle tables, ~55+ HTTP routes, error/header contract, MMKV repos
- [`docs/architecture/01_production_architecture_and_scaling.md`](./architecture/01_production_architecture_and_scaling.md) — Earlier scaling blueprint (preserved for history; Section 1 audit is superseded by `HLD.md`)

## 4. Scoped Domain Context (`docs/context/`)
Load **only** the domain(s) your task touches:
- [`PROJECT_STATE.md`](./context/PROJECT_STATE.md) — Compressed living state: milestones, shifts, open risks
- [`auth.md`](./context/auth.md) — Better Auth, Bearer/OTP/OAuth, attestation, CSRF rationale, rate limits
- [`database.md`](./context/database.md) — PostgreSQL/Drizzle, migrations, Valkey, S3/R2/RustFS photos, MMKV repositories
- [`api.md`](./context/api.md) — Hono app, middleware, route modules, `shared/api.ts`, Zod schemas, webhooks
- [`frontend.md`](./context/frontend.md) — Expo Router layout, thin screens, UI design system & ESLint AST guardrails, local-first client
- [`ai.md`](./context/ai.md) — Gemini models, deterministic-first ordering, prefix caching, quotas/cost, live evals
- [`infra.md`](./context/infra.md) — Docker Compose, `server/Dockerfile`, Coolify/Hetzner/R2, dev vs. prod pipelines, EAS Update note

## 5. Agent Roles (`.ai/roles/`)
- [`planner.md`](../.ai/roles/planner.md) — Requirements / HLD / LLD authoring (`docs/` only)
- [`backend.md`](../.ai/roles/backend.md) — `shared/` + `server/src/` implementation
- [`frontend.md`](../.ai/roles/frontend.md) — `app/` + `components/` + `lib/` + `context/` implementation
- [`database.md`](../.ai/roles/database.md) — `server/src/db/`, `server/drizzle/`, `lib/db/repositories/`
- [`tester.md`](../.ai/roles/tester.md) — Unit, integration, golden, Maestro E2E, live `evals/` verification
- [`security-reviewer.md`](../.ai/roles/security-reviewer.md) — Read-only security, auth, secrets, billing, SSRF & prompt-injection auditor

## 6. Testing, Verification & Live AI Evals
- [`docs/TESTING.md`](./TESTING.md) — Full testing matrix (unit, integration, golden, E2E, live evals) & coverage gaps
- [`docs/testing/cal_ai_testing_pipeline_non_technical_overview.md`](./testing/cal_ai_testing_pipeline_non_technical_overview.md) — 9-stage `$0` testing strategy guide
- [`scripts/verify.sh`](../scripts/verify.sh) — Unified ordered verification gate (`npm run verify`)
- [`evals/README.md`](../evals/README.md) — Live Gemini eval suite (wraps `eval:photos` + text/coach/voice/menu/recipe/injection runner)
- [`evals/rubric.md`](../evals/rubric.md) — Scoring rubric (accuracy, relevance, grounding, policy, tool/tier selection, task completion)
- [`server/scripts/eval-photos/run.ts`](../server/scripts/eval-photos/run.ts) — Weighed-plate meal photo eval (`npm --prefix server run eval:photos`)
- [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) — Automated PR/push CI gate
- [`.github/workflows/security.yml`](../.github/workflows/security.yml) — Automated secret scanning + dependency audit
- [`.github/workflows/e2e-ui-matrix.yml`](../.github/workflows/e2e-ui-matrix.yml) — Manual full Android/iOS Maestro matrix

## 7. Issue Tracking & Product Docs (Existing)
- [`docs/issues/TRACKER.md`](./issues/TRACKER.md) — Active bugs & perf bottlenecks (`issue-XXXX.md`)
- [`docs/ui/`](./ui/README.md) — UI roadmap, wireframes, visual references
- [`docs/pricing/`](./pricing/01_global_rollout_master_plan.md) — Global rollout & SKU pricing matrix
- [`docs/marketing/`](./marketing/README.md) — Growth & funnel strategy (AI plugins, paid vs. organic, directory SEO, email lifecycle)
- [`docs/legal/`](./legal/README.md) — Legal copy sources
- [`server/README.md`](../server/README.md) — Server local setup guide *(note: route table lists 11 core routes; see `schemas-and-contracts.md` for full 55+ route map)*

## 8. Key Source Anchors
- HTTP contract: [`shared/api.ts`](../shared/api.ts)
- Server bootstrap & routes: [`server/src/app.ts`](../server/src/app.ts), [`server/src/createServer.ts`](../server/src/createServer.ts)
- DB schema & migration: [`server/src/db/schema.ts`](../server/src/db/schema.ts), [`server/drizzle/0000_init.sql`](../server/drizzle/0000_init.sql)
- Env validation: [`server/src/env.ts`](../server/src/env.ts)
- Client API wrapper: [`lib/api/client.ts`](../lib/api/client.ts)
- MMKV helper: [`lib/storage/mmkv.ts`](../lib/storage/mmkv.ts)
- Theme tokens: [`lib/ui/theme.ts`](../lib/ui/theme.ts)

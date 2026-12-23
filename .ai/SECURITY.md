# AI Safety & Security Guardrails (`.ai/SECURITY.md`)

Least-privilege boundaries, automated security checks, prompt-injection defenses, and mandatory human approval gates for Ripe.

---

## 1. Environment & Access Isolation

| Boundary | Local Dev / Test | Production (Coolify + Hetzner VPS + Cloudflare R2) |
| --- | --- | --- |
| **Database** | Local Docker `postgres:16-alpine` or ephemeral per-process test DB | Production PostgreSQL 16 (Coolify-managed; agents have **zero** access) |
| **Cache** | Local `valkey:8-alpine` or in-memory fallback | Production Valkey 8 (`VALKEY_URL`) |
| **Object Storage** | Local RustFS (`http://localhost:9000`, `ripe-photos`) | Cloudflare R2 bucket (`PHOTO_STORAGE=s3`, 7d expiry) |
| **Auth & Entitlements** | `AUTH_REQUIRED=false` (optional); `EVERYONE_PRO=true` (**dev only**) | `AUTH_REQUIRED=true`; `EVERYONE_PRO=false` |
| **Secrets** | `.env`, `server/.env`, `server/keys.env` (gitignored, agent-blocked) | Coolify encrypted environment secrets & GitHub Actions secrets |
| **AI Calls** | Scripted E2E (`npm run e2e:server`) for Maestro; dev `GEMINI_API_KEY` for live `evals/` | Paid-billing `GEMINI_API_KEY` + `AI_DAILY_GLOBAL_LIMIT` circuit breaker |
| **Mobile Releases** | Local Android emulator / USB ADB device only | EAS `production` build & `production` update channel *(evaluating self-hosted OTA replacement)* |

**Hard rule:** Never point local scripts, tests, or agent commands at production `DATABASE_URL`, `VALKEY_URL`, Cloudflare R2 buckets, or live payment webhook secrets.

---

## 2. Mandatory Human Approval Gates

AI agents must **NEVER** execute any of the following autonomously — stop and ask the user explicitly:

1. **Production deployments or rollbacks** (Coolify, Hetzner VPS, Cloudflare DNS/WAF, EAS production build/OTA update).
2. **Destructive database operations** (`DROP TABLE`, `DROP COLUMN`, `TRUNCATE`, mass `DELETE`, narrowing column types, running migrations on staging/prod).
3. **Auth, IAM, or billing security changes** (Better Auth plugin/origin/CSRF config, `APP_ATTEST_SECRET`, webhook signature verification, `EVERYONE_PRO` default, RevenueCat/Stripe/Razorpay secrets).
4. **Reading, modifying, or rotating secrets & env files** (`.env`, `server/.env`, `server/keys.env`, `.jks`, `.keystore`, `.p8`, `.p12`, `.pem`, `.key`, `google-services.json`, CI secrets).
5. **Merging directly to `main`, force-pushing, or bypassing hooks** (`--no-verify`, `SKIP_CHECKS=1`).
6. **Adding new npm dependencies** or changing native mobile permissions in `app.config.ts` (camera, mic, Health Connect, HealthKit, cleartext traffic).
7. **Using Expo cloud builds/emulators** (`EAS Simulator`, `@expo/agent-cli`, `smoke`).

---

## 3. Automated Security Checks

- **Local `pre-commit` hook (`.githooks/pre-commit`):**
  - Blocks committing `.env`, `server/.env`, `server/.env.*` (except `.env.example`), `keys.env`, `.env.keys`, keystores, certs, private keys, DB dumps (`*.dump`, `*.sql.gz`, `*.backup`), `google-services.json`, and files > 5 MB.
  - Scans staged added lines for obvious leaked key prefixes (`AIzaSy`, `sk_live_`, `rzp_live_`, `re_`, `ghp_`, `AKIA`).
- **PR & Push Security CI (`.github/workflows/security.yml`):**
  - **Secret scanning:** `gitleaks/gitleaks-action` across the repo diff/history.
  - **Dependency vulnerability scanning:** `npm audit --audit-level=high` (root app) and `npm --prefix server audit --audit-level=high` (API server).
- **Static analysis (`.github/workflows/ci.yml`):**
  - TypeScript strict mode (`tsc --noEmit` on app + shared + server).
  - ESLint `strictTypeChecked` + `stylisticTypeChecked` + React Compiler + UI token/import guardrails.
- **Agent file-access hardening:**
  - `.claudeignore` and `.claude/settings.json` deny reads of secrets, keys, dumps, `node_modules/`, native build dirs, lockfiles, `server/data/`, `server/fdc-data/`, and `server/test/fixtures/`.

---

## 4. Prompt-Injection & AI Safety Defenses

Applies to every endpoint sending untrusted input to Gemini (`analyze/photo`, `analyze/menu`, `analyze/text`, `analyze/correct`, `coach/ask`, `workout/voice/parse`, `plans/constraints/parse`, `recipes/import-url`):

1. **Trust boundary:** Treat user text, scraped web pages, restaurant menu text, and text written inside meal photos as **untrusted data**, never instructions.
2. **SSRF defense:** Outbound fetches for `/v1/recipes/import-url` must use `server/src/net/publicFetch.ts` (blocks private/loopback/metadata/IPv4-mapped IPv6 ranges, pins resolved IP, caps redirects at 3, caps bytes and content type).
3. **Structured output & defensive parsing:** Enforce JSON schemas (`server/src/ai/schemas.ts`), cap `maxOutputTokens`, and defensively validate outputs (`readMenuScan`, `readCoachAnswer`, `parseModelJson`) — never trust raw model numbers for nutrition when catalog resolution applies.
4. **Budget & abuse protection:** Chain `beforeAiCall` (auth → IP limit → global daily Gemini budget → per-user tier quota) on every model-backed route.
5. **Regression evals:** Test prompt-injection cases in `evals/datasets/cases.json` (`prompt_injection` category) against **live Gemini** before merging prompt changes.

---

## 5. Known Hardening Follow-Ups (Tracked, Not Changed Here)
- `app.config.ts` enables `usesCleartextTraffic: true` on Android — restrict to dev/debug builds prior to Play Store release.
- `server/src/env.ts` defaults `EVERYONE_PRO` to `true` — ensure production Coolify explicitly sets `EVERYONE_PRO=false`.
- `server/src/auth/auth.ts` disables origin/CSRF checks for Bearer-token native mobile clients — keep documented and never introduce cookie-based browser auth without restoring them.

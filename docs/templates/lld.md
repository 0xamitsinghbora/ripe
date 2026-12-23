# Low-Level Design (LLD) — `<Feature Name>`

> **Status:** `Draft` | `In Review` | `Approved` | `Implemented` | `Superseded`
> **Requirements:** [requirements.md](./requirements.md) · **HLD:** [hld.md](./hld.md)
> **Issue(s):** `ISSUE-XXXX`
> **Implementation Order:** `shared/` → `server/` → `lib/` → `components/` & `app/`

---

## 1. Exact File Plan

List every file to create or modify (no surprise edits outside this list).

| Layer | Path | Action (`NEW` / `UPDATE`) | Purpose |
| --- | --- | --- | --- |
| `shared/` | `shared/...` | | Types / pure logic / API contract |
| `server/` | `server/src/...` | | Routes / Zod / DB / services / prompts |
| `lib/` | `lib/...` | | Hooks / MMKV repository / API client |
| `ui/` | `components/...`, `app/...` | | Thin screens & reusable primitives |
| `tests/` | `*.test.ts`, `server/test/*.test.ts`, `.maestro/...`, `evals/...` | | Automated verification |

---

## 2. Shared Types & API Contracts (`shared/api.ts`, `shared/domain.ts`)

### Endpoint: `<METHOD> /v1/<path>`
- **Auth:** `public` | `optionalAuth` | `requireAuth` | `requirePro` | `webhookSignature`
- **Rate limit / quota:** `<e.g., planLimit (60/hr/IP) | aiLimit (30/hr/IP) + checkAndConsumeAiQuota + globalDailyAiLimit>`
- **Request Zod schema (`server/src/routes/requestSchemas.ts`):**
  ```ts
  // Exact fields, bounds, max lengths, defaults
  ```
- **Response type (`shared/api.ts`):**
  ```ts
  // Exact response payload type
  ```
- **Error codes returned** (always `{ error: { code: ApiErrorCode, message: string } }`):
  - `400 bad_request`: ...
  - `401 unauthorized`: ...
  - `403 forbidden`: ...
  - `404 not_found`: ...
  - `429 rate_limited`: ...
  - `503 ai_unavailable`: ...

---

## 3. Database & Local Persistence Changes

### PostgreSQL / Drizzle (`server/src/db/schema.ts`)
- **Tables/columns added or altered:** exact names, types, nullability, defaults, foreign keys (`onDelete`).
- **Indexes & constraints:** unique indexes, query indexes.
- **Migration safety:** additive vs. destructive? (Destructive migrations require explicit human approval per `.ai/SECURITY.md`.)
- **Migration command:** `npm --prefix server run db:generate` (committed in `server/drizzle/`).

### Valkey Keys & TTLs (if applicable)
- Key pattern, TTL, fallback behavior when `VALKEY_URL` is unset or unreachable.

### Client MMKV Repository (`lib/db/repositories/`)
- Key name(s), value shape, migration/default fallback on missing/corrupt JSON, sync behavior with `user_sync_state`.

---

## 4. Auth, Permissions & Entitlements

- Who can read/write each record? (Confirm `userId` scoping on every DB query and object storage read.)
- Behavior when `AUTH_REQUIRED=false` (local dev) vs. `AUTH_REQUIRED=true` (prod).
- Behavior when `EVERYONE_PRO=true` (dev only) vs. `EVERYONE_PRO=false` (prod).
- Required headers (`Authorization: Bearer`, `X-App-Attest` when enabled, consent-gated `X-PostHog-Distinct-Id`).

---

## 5. AI / Prompt Design (Omit if No LLM Call)

- **Deterministic-first check:** Exact local/server parser checked before Gemini is called.
- **Model & settings:** `DEFAULT_MODEL` / `DEFAULT_PHOTO_MODEL`, `thinking`, `mediaResolution`, `maxOutputTokens`, JSON schema (`server/src/ai/schemas.ts`).
- **Prompt location:** `server/src/ai/prompts.ts` (static system instruction for prefix caching vs. dynamic user content).
- **Prompt-injection & safety guards:** Untrusted input delimiting, output sanitization, defensive reply parser.
- **Live eval plan:** Cases added to `evals/` (or `server/scripts/eval-photos/`) and pass threshold.

---

## 6. Error Handling & Edge Cases

| Scenario | Expected Behavior | User-Facing Copy / Fallback |
| --- | --- | --- |
| Offline / timeout | `ApiRequestError` (`offline`) | |
| Invalid input / oversized body | `400 bad_request` | |
| Missing/expired token | `401 unauthorized` | |
| Free user hits quota / Pro gate | `403 forbidden` or `429 rate_limited` | |
| Gemini unavailable / malformed JSON | `503 ai_unavailable` or deterministic fallback | |
| Double-submit / concurrent identical call | Coalescing / idempotency | |
| Empty / zero / extreme values / TZ rollover | | |

---

## 7. UI & Accessibility Notes (If Touching App)

- Reuse existing `components/ui/` primitives and `lib/ui/` tokens (`useColorFamily`, `radius`, `typeScale`, Plus Jakarta Sans, no hex literals, no gradients, no `✦`).
- `screenTestId` (`lib/ui/screenTestId.ts`) and Maestro flow updates in `.maestro/audit/` + `scripts/e2e/flowManifest.ts`.
- Dark mode contrast, safe-area insets, dynamic font scale (`1.3`).

---

## 8. Acceptance Criteria & Test Matrix

Trace every criterion back to an FR ID and a concrete automated test:

- [ ] **AC-1 (FR-1):** `<testable statement>` → `<unit / integration / E2E test file>`
- [ ] **AC-2 (FR-2):** `<testable statement>` → `<test file>`
- [ ] **AC-3 (Security):** `<cross-user / quota / validation check>` → `server/test/...`
- [ ] **AC-4 (Eval, if AI):** Live Gemini eval passes rubric thresholds → `evals/` or `npm --prefix server run eval:photos`
- [ ] **Gate:** `npm run verify` (or `npm run check`) passes with zero errors; local ADB screenshot inspected if UI changed.

---

## 9. Human Review Sign-Off (Before Coding)

- **Reviewer:** `<name>` · **Date:** `YYYY-MM-DD` · **Decision:** `[ ] Approved` · `[ ] Revise`

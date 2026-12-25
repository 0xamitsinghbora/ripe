# Low-Level Design (LLD) — ChatGPT & Gemini MCP Plugin (with Web Checkout)

> **Status:** `Approved`
> **Requirements:** [requirements.md](./requirements.md) · **HLD:** [hld.md](./hld.md)
> **Issue(s):** [ISSUE-0001](../../issues/issue-0001.md)
> **Implementation Order:** `shared/` → `server/` → `lib/` → tests

---

## 1. Exact File Plan

> **Dependency approval required before coding:** Add `@modelcontextprotocol/sdk` (Streamable HTTP + server primitives) to `server/package.json`. Reuse existing `zod`, `hono`, `drizzle-orm`, `ioredis`, `node:crypto`, and `better-auth` — no separate OAuth SaaS SDK required unless human reviewer prefers Better Auth's official OAuth provider plugin.

| Layer | Path | Action (`NEW` / `UPDATE`) | Purpose |
| --- | --- | --- | --- |
| `shared/` | `shared/mcp.ts` | `NEW` | Scope constants, freemium tool matrix, MCP DTO types, `McpInboxItem` schema types, upgrade payload type |
| `server/` | `server/src/db/schema.ts` | `UPDATE` | Add `mcp_oauth_clients`, `mcp_oauth_tokens`, `mcp_inbox_items` tables (additive only) |
| `server/` | `server/drizzle/000X_mcp_plugin.sql` | `NEW` | Generated via `npm --prefix server run db:generate` |
| `server/` | `server/src/env.ts` | `UPDATE` | Add `MCP_ENABLED`, `MCP_ACCESS_MODE`, `MCP_PUBLIC_BASE_URL`, `MCP_FREE_WEEKLY_LOGS`, `MCP_ALLOWED_OAUTH_REDIRECTS`, `MCP_ALLOWED_RETURN_ORIGINS` |
| `server/` | `server/src/services/billing.ts` | `UPDATE` | Add `resolveStrictCheckoutReturnUrl(candidate, allowedOrigins, fallbackUrl)` (never allows arbitrary `https://` hosts for MCP checkout) |
| `server/` | `server/src/mcp/config.ts` | `NEW` | Typed MCP config & allowlist parsers |
| `server/` | `server/src/mcp/oauth.ts` | `NEW` | PKCE (`S256`) validation, hashed opaque tokens, rotation, revocation, CSRF token helper, consent HTML renderer |
| `server/` | `server/src/mcp/tools.ts` | `NEW` | Zod-validated tool definitions, scope checks, `freemium_funnel` / `pro_only` gate, double-billing-safe checkout helper, inbox insert + idempotency |
| `server/` | `server/src/mcp/server.ts` | `NEW` | Wires `@modelcontextprotocol/sdk` server instance to Ripe tool handlers |
| `server/` | `server/src/routes/mcpRoutes.ts` | `NEW` | Mounts `/mcp`, `/.well-known/oauth-protected-resource`, `/.well-known/oauth-authorization-server`, `/oauth/authorize`, `/oauth/token`, `/oauth/revoke`, `/checkout/return` |
| `server/` | `server/src/routes/authAndSync.ts` | `UPDATE` | Add `GET /v1/sync/inbox` and `POST /v1/sync/inbox/ack`; revoke MCP tokens on `DELETE /v1/me` and `POST /v1/auth/sessions/revoke-others` |
| `server/` | `server/src/app.ts` | `UPDATE` | Register `mcpRoutes` outside `/v1/*` attestation middleware; add `mcpLimit` + `oauthLimit` |
| `lib/` | `lib/api/client.ts` | `UPDATE` | Add `fetchMcpInbox()` and `ackMcpInbox(ids)` typed methods |
| `lib/` | `lib/sync/mcpInboxMerge.ts` | `NEW` | Pure deterministic merge helper (no JSX) for meal/workout inbox items into MMKV shapes |
| `lib/` | `lib/sync/cloudSync.ts` | `UPDATE` | Pull & merge `/v1/sync/inbox` before pushing `PUT /v1/sync/state`, then ack applied IDs |
| `tests/` | `server/test/mcp.test.ts` | `NEW` | Tool gating (`freemium_funnel` vs `pro_only`), double-billing check, inbox idempotency, cross-user IDOR, checkout redirect allowlist |
| `tests/` | `server/test/mcpOauth.test.ts` | `NEW` | PKCE `S256`, invalid `redirect_uri`, CSRF rejection, token rotation, revocation on `DELETE /v1/me` |
| `tests/` | `lib/sync/mcpInboxMerge.test.ts` | `NEW` | Offline merge, duplicate ID idempotency, malformed payload skipping |

---

## 2. Shared Types & API Contracts

### OAuth Scopes (`shared/mcp.ts`)
```ts
export const MCP_SCOPES = [
  "nutrition:read",
  "nutrition:write",
  "plans:read",
  "billing:checkout",
] as const;
export type McpScope = (typeof MCP_SCOPES)[number];
```

### MCP Tool Matrix (`freemium_funnel` launch mode)

| Tool Name | Required Scope | Free Tier (`freemium_funnel`) | Pro Tier | Gemini Call? |
| --- | --- | --- | --- | --- |
| `get_today_summary` | `nutrition:read` | Allowed (today snapshot + `lastSyncedAt`) | Allowed (+ 7d/30d trends) | No |
| `lookup_barcode` | `nutrition:read` | Allowed (cached OFF lookup) | Allowed | No |
| `check_meal_feasibility` | `plans:read` | Allowed (1-day deterministic check) | Allowed (1- or 7-day plan) | No |
| `log_meal_structured` | `nutrition:write` | Capped (`MCP_FREE_WEEKLY_LOGS`, default `3`/week) | Unlimited | No |
| `log_workout_structured` | `nutrition:write` | Counts toward same weekly cap (`3`/week) | Unlimited | No |
| `swap_meal` | `plans:read` | Returns upgrade payload (`pro_required`) | Allowed (deterministic swap) | No |
| `get_nutrition_recalibration` | `nutrition:read` | Returns upgrade payload (`pro_required`) | Allowed (adaptive TDEE) | No |
| `ask_ripe_coach` | `nutrition:read` | Returns upgrade payload (`pro_required`) | Allowed (`beforeAiCall`) | Yes (Pro) |
| `get_meal_recipe` | `plans:read` | Prebuilt library hit only; else upgrade payload | Allowed (library → cache → Gemini) | On miss (Pro) |
| `get_upgrade_checkout` | `billing:checkout` | Generates signed Stripe/Razorpay link if non-paid | Returns `{ alreadySubscribed: true, source, status }` | No |

### Standard Pro-Gate Upgrade Payload (`shared/mcp.ts`)
```ts
export type McpUpgradeRequired = {
  upgradeRequired: true;
  feature: string;
  message: string;
  alreadySubscribed?: false;
  checkoutUrl?: string; // omitted if billing provider unconfigured or scope missing
  provider?: "stripe" | "razorpay";
  skuId?: string;
  expiresAt?: string;
};
```

### HTTP Endpoints (`server/src/routes/mcpRoutes.ts` & `authAndSync.ts`)

| Method & Path | Auth | Rate Limit | Notes |
| --- | --- | --- | --- |
| `GET /.well-known/oauth-protected-resource` | Public | `oauthLimit` (120/hr/IP) | RFC 9728 metadata pointing to authorization server |
| `GET /.well-known/oauth-authorization-server` | Public | `oauthLimit` | RFC 8414 metadata (`S256` only, supported scopes) |
| `GET /oauth/authorize` | Ripe browser session (or sign-in redirect) | `oauthLimit` | Validates client + exact `redirect_uri` + PKCE `S256`; renders consent screen with CSRF token |
| `POST /oauth/authorize` | Ripe browser session + CSRF cookie/field | `oauthLimit` | Checks `Origin` header matches `MCP_PUBLIC_BASE_URL`; mints 60s single-use code in Valkey |
| `POST /oauth/token` | Public (PKCE / refresh token) | `oauthLimit` (60/hr/IP) | Supports `authorization_code` (mandatory `code_verifier`) and `refresh_token` (rotation) |
| `POST /oauth/revoke` | Public (valid token) | `oauthLimit` | Revokes access/refresh token family |
| `POST / GET / DELETE /mcp` | Bearer OAuth token (`mcp_oauth_tokens`) | `mcpLimit` (120/hr/user) | Streamable HTTP MCP transport; exempt from mobile `X-App-Attest`; returns `401` with `WWW-Authenticate` metadata link when missing/expired |
| `GET /checkout/return` | Public | `oauthLimit` | Minimal confirmation HTML (`status=success\|cancel`); renders redirect button **only** if `returnTo` matches `MCP_ALLOWED_RETURN_ORIGINS` |
| `GET /v1/sync/inbox` | Mobile Bearer session (`requireAuth`) | Existing sync limit | Returns pending `mcp_inbox_items` (`limit 200`, oldest first) scoped to `user.id` |
| `POST /v1/sync/inbox/ack` | Mobile Bearer session (`requireAuth`) | Existing sync limit | Body `{ ids: string[] }` (max 200 UUIDs); marks owned items `applied` |

### Error Contract
All non-2xx HTTP responses reuse `{ error: { code: ApiErrorCode, message: string } }`. Tool-level paywall gates return a **successful MCP tool result** with `upgradeRequired: true` (never crash the host LLM with HTTP 500) so ChatGPT/Gemini renders a helpful upgrade message + checkout link cleanly.

---

## 3. Database & Local Persistence Changes

### PostgreSQL / Drizzle (`server/src/db/schema.ts` — additive migration only)

1. **`mcp_oauth_clients`**
   - `clientId` (`text`, PK)
   - `name` (`text`, not null)
   - `redirectUris` (`jsonb` `string[]`, not null)
   - `allowedScopes` (`jsonb` `McpScope[]`, not null)
   - `isActive` (`boolean`, not null, default `true`)
   - `createdAt` (`timestamptz`, not null, defaultNow)
2. **`mcp_oauth_tokens`**
   - `id` (`uuid`, PK, defaultRandom)
   - `userId` (`text`, FK → `user.id` `onDelete: "cascade"`, not null)
   - `clientId` (`text`, FK → `mcp_oauth_clients.clientId` `onDelete: "cascade"`, not null)
   - `accessTokenHash` (`text`, unique index, not null — SHA-256 hex, never store plaintext)
   - `refreshTokenHash` (`text`, unique index, not null)
   - `scopes` (`jsonb` `McpScope[]`, not null)
   - `accessExpiresAt` (`timestamptz`, not null) — `now + 1h`
   - `refreshExpiresAt` (`timestamptz`, not null) — `now + 30d`
   - `revokedAt` (`timestamptz`, nullable)
   - `createdAt` (`timestamptz`, not null, defaultNow)
   - Index: `mcp_oauth_tokens_user_idx` on `(userId)`
3. **`mcp_inbox_items`**
   - `id` (`uuid`, PK, defaultRandom)
   - `userId` (`text`, FK → `user.id` `onDelete: "cascade"`, not null)
   - `kind` (`text`, not null — `"meal_log" | "workout_log"`)
   - `idempotencyKey` (`text`, not null, max 128 chars)
   - `payload` (`jsonb`, not null — validated structured meal/workout entry)
   - `sourceHost` (`text`, nullable — `"chatgpt" | "gemini" | "claude" | "other"`)
   - `status` (`text`, not null, default `"pending"` — `"pending" | "applied"`)
   - `createdAt` (`timestamptz`, not null, defaultNow)
   - `appliedAt` (`timestamptz`, nullable)
   - Unique index: `mcp_inbox_user_idem_uidx` on `(userId, idempotencyKey)`
   - Index: `mcp_inbox_user_status_created_idx` on `(userId, status, createdAt)`

### Valkey Keys & TTLs
- `oauth:code:<sha256>` — JSON `{ userId, clientId, redirectUri, scopes, codeChallenge }`, TTL `60s` (single-use `GETDEL`).
- `mcp:token:<accessTokenHash>` — JSON `{ userId, clientId, scopes, accessExpiresAt }`, TTL `60s` (invalidated immediately on revoke/`DELETE /v1/me`).
- `mcp:quota:week:<userId>:<isoYearWeek>` — integer counter for free-tier weekly structured logs (mirrored to durable `quota_usage` key `mcp:week:<userId>:<isoYearWeek>` so Valkey restart cannot reset free caps).
- Fallback when `VALKEY_URL` is unset (dev/tests only): DB-backed `quota_usage` + in-memory OAuth code map with expiry check.

### Client MMKV Merge (`lib/sync/mcpInboxMerge.ts`)
- Pure function `mergeMcpInboxItems({ items, existingMeals, existingWorkouts })` returns deduplicated merged arrays + `appliedIds`.
- Uses deterministic item IDs (`mcp_${item.id}`) so duplicate pulls are strictly idempotent.
- Skips malformed entries defensively (never crashes sync; logs to Sentry/dev console without PII).

---

## 4. Auth, Permissions & Entitlements

- **Owner scoping:** Every read/write queries with `eq(table.userId, token.userId)`.
- **Double-billing guard (`get_upgrade_checkout` & Pro-gate helper):**
  ```ts
  const entitlement = await getUserEntitlement({ db, valkey, userId });
  if (entitlement.isPaid) {
    return { upgradeRequired: false, alreadySubscribed: true, source: entitlement.source, status: entitlement.status };
  }
  ```
- **Checkout redirect safety:** Call `resolveStrictCheckoutReturnUrl(returnTo, config.allowedReturnOrigins, fallback)` — accepts **only** exact origins from `MCP_ALLOWED_RETURN_ORIGINS` (e.g., `https://ripe.app`, `https://chatgpt.com`, `https://gemini.google.com`). Rejects arbitrary `https://` URLs and non-HTTPS schemes (except `http://localhost` when `NODE_ENV !== "production"`).
- **Provider selection:** Uses `user.region` (`IN` → Razorpay; all other markets → Stripe), reusing `shared/pricing/catalog.ts` default annual SKU for that market.
- **Dev vs. Prod:**
  - `EVERYONE_PRO=true` (dev only): All tools behave as Pro unless `EVERYONE_PRO=false` is set locally to test the paywall/checkout path.
  - `MCP_ACCESS_MODE`: `"freemium_funnel"` (launch default) | `"pro_only"` (instant kill switch).
  - `AUTH_REQUIRED=true` in prod; `/mcp` **always** requires a valid OAuth token even in dev when `MCP_ENABLED=true`.

---

## 5. AI / Prompt Design

- **Free tier (`freemium_funnel`):** **Zero** Gemini calls. Only deterministic barcode, feasibility, snapshot, prebuilt recipe library, and structured numeric log tools.
- **Pro AI tools (`ask_ripe_coach`, `get_meal_recipe` cache/library miss):** Delegate to existing services (`coachTemplates.ts` → Gemini via `beforeAiCall`; `recipes.prebuild` library → cache → Gemini). No new prompts introduced in v1.
- **Prompt-injection guard:** External tool strings (`name`, `notes`, `mealLabel`) are Zod-bounded (`<= 200` chars), stripped of control characters, and returned strictly as JSON fields (never interpolated into instruction strings).

---

## 6. Error Handling & Edge Cases

| Scenario | Expected Behavior | User-Facing Copy / Fallback |
| --- | --- | --- |
| Missing / expired / revoked OAuth token | `401 unauthorized` + `WWW-Authenticate` header | Host prompts user to reconnect Ripe |
| Valid token, missing scope (`nutrition:write`) | Tool returns structured scope error | "Reconnect Ripe and grant write permission to log meals." |
| Free user hits `3`/week log cap | Tool returns `McpUpgradeRequired` + signed checkout link | "You've used your 3 free weekly logs. Upgrade to Ripe Pro to keep logging and sync to your phone." |
| Already paying via RevenueCat on mobile | Never creates Stripe/Razorpay session | Returns `alreadySubscribed: true, source: "revenuecat"` |
| Duplicate MCP retry (`idempotencyKey` exists) | Unique constraint catches duplicate; returns existing inbox item ID | No double-logged meal |
| Pending inbox reaches cap (`200`) | Rejects new inbox writes with clear error | "Open the Ripe app to sync your recent logs before adding more." |
| Invalid `returnTo` origin on `/checkout/return` | Falls back to Ripe confirmation page (no redirect) | Shows confirmation + "Open Ripe mobile app" instructions |
| `MCP_ENABLED=false` | `503 ai_unavailable` / disabled message on `/mcp` | Clean rollback switch |
| User deletes Ripe account (`DELETE /v1/me`) | Cascades `mcp_oauth_tokens` + `mcp_inbox_items`, clears Valkey cache | Immediate access revocation |

---

## 7. Acceptance Criteria & Test Matrix

- [x] **AC-1 (FR-1, FR-3):** `POST /mcp` lists and executes v1 tools reusing existing services with strict Zod bounds → `server/test/mcp.test.ts`
- [x] **AC-2 (FR-2):** OAuth 2.1 requires PKCE `S256`, exact `redirect_uri`, valid CSRF token on `POST /oauth/authorize`, rotates refresh tokens, and revokes tokens on `DELETE /v1/me` / `/oauth/revoke` / `revoke-others` → `server/test/mcpOauth.test.ts`
- [x] **AC-3 (FR-4):** Concurrent offline mobile `PUT /v1/sync/state` never erases pending `mcp_inbox_items`; mobile merge is idempotent and acked cleanly (cross-user IDOR verified) → `server/test/mcp.test.ts` + `lib/sync/mcpInboxMerge.test.ts`
- [x] **AC-4 (FR-5):** Under `freemium_funnel` (`EVERYONE_PRO=false`), free user succeeds on barcode/feasibility/snapshot and up to `3` weekly structured logs, hits `upgradeRequired: true` on 4th log / Pro tools, and triggers `0` Gemini calls → `server/test/mcp.test.ts`
- [x] **AC-5 (FR-6, FR-7):** Active RevenueCat subscriber never gets a Stripe/Razorpay checkout link; free user gets a signed checkout URL bound to `userId` with strict return-URL allowlist rejecting evil origins → `server/test/mcp.test.ts`
- [x] **AC-6 (FR-9):** Mobile `/v1/*` attestation remains enforced while `/mcp` and `/oauth/*` reject unauthenticated requests → `server/test/mcp.test.ts`
- [x] **AC-7 (FR-10):** Simulated signed Stripe/Razorpay webhook immediately unlocks Pro on the next `/mcp` tool call → `server/test/mcp.test.ts`
- [x] **AC-8 (Live host test):** Connected live server over Cloudflare Tunnel to **both Google Gemini Apps Developer Mode** (`ripe-gemini-dev`, redirect `https://oauth-redirect.googleusercontent.com/r/user_bound_custom-mcp-30118c70241f2ba7d2066faf`) **and ChatGPT custom MCP** (`ripe-chatgpt-dev`, redirect `https://chatgpt.com/connector/oauth/87LPqg-IEcuy`): both completed `GET/POST /oauth/authorize` (`200`/`302`), `POST /oauth/token` PKCE `S256` exchange (`200`, `10ms`), active rows in `mcp_oauth_tokens`, and live Streamable HTTP `POST/GET /mcp` (`200`/`202`, `5–10ms`). Also passed 14/14 HTTPS E2E checks against real Valkey + Postgres.
- [x] **Gate:** `typecheck`, targeted `eslint`, `app/shared` tests (`1,183/1,183`), `server` tests (`583/583` after `authRoutes.test.ts` mock fix), and `server` build pass with zero errors.

---

## 8. Human Review Sign-Off (Before Coding)

- **Reviewer:** Project owner (chat approval via question prompt) · **Date:** `2026-12-25` · **Decision:** `[x] Approved` · `[ ] Revise`
- **Explicit Approvals Confirmed:**
  1. Approved adding `@modelcontextprotocol/sdk` to `server/package.json` with a minimal custom OAuth 2.1 + PKCE module.
  2. Confirmed `MCP_FREE_WEEKLY_LOGS=3` and placeholder allowlist (`https://ripe.app`, `https://chatgpt.com`, `https://gemini.google.com`) configurable via env vars.

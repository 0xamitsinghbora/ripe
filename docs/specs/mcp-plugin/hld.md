# High-Level Design (HLD) — ChatGPT & Gemini MCP Plugin (with Web Checkout)

> **Status:** `Approved`
> **Requirements Spec:** [requirements.md](./requirements.md)
> **Issue(s):** [ISSUE-0001](../../issues/issue-0001.md)
> **Owner:** Engineering · **Created:** `2026-12-25` · **Last Updated:** `2026-12-25`

---

## 1. Context & Scope

- **Summary:** Expose a single remote **Model Context Protocol (MCP)** server inside `server/` over Streamable HTTP (`/mcp`) so Ripe integrates once across **ChatGPT** (Apps SDK / MCP), **Google Gemini** (Connected Apps / Developer Mode), and Claude. Users authenticate via **OAuth 2.1 + PKCE** (`S256`). Launching in **Mode B (`freemium_funnel`)**, free users get narrow deterministic teasers (`barcode`, `1-day feasibility`, `today's macro snapshot`, and capped weekly structured logs — default `3`/week, `$0` Gemini cost). Pro-gated tools return a signed **Stripe / Razorpay external web checkout link** with allowlisted redirect-back, preventing double-billing against active RevenueCat subscriptions. External logs land in a conflict-safe server-side inbox (`mcp_inbox_items`) merged idempotently into mobile MMKV on sync. Satisfies `FR-1` through `FR-12`.
- **Non-goals:**
  - Native in-chat payment protocols (OpenAI ACP / Instant Checkout, Google UCP / AP2).
  - Interactive MCP Apps inline UI widgets (`@modelcontextprotocol/ext-apps`) — deferred to v2.
  - Exposing raw photo/plate uploads, skin photos, or family members' private logs over MCP.
  - Steering mobile iOS/Android app users to web checkout (store anti-steering compliance).

---

## 2. System Architecture & Component Boundaries

```mermaid
flowchart LR
    Host["ChatGPT / Gemini / Claude"] -->|"OAuth 2.1 + PKCE"| OAuth["/oauth/* + Consent UI (server/src/mcp/oauth.ts)"]
    Host -->|"Streamable HTTP + Bearer OAuth Token"| MCP["/mcp Endpoint (server/src/routes/mcpRoutes.ts)"]
    MCP --> Gate["Auth + Scope + Freemium Gate (mcpMode / entitlements)"]
    Gate -->|"Free/Pro Deterministic"| Services["Existing Services & shared/ Engines"]
    Gate -.->|"Pro-only & Quota Checked"| AI["Gemini API (via beforeAiCall)"]
    Gate -->|"Non-Pro hits Pro tool"| Billing["createCheckoutSession (Stripe / Razorpay)"]
    Billing -->|"Hosted Checkout"| WebPay["Verified Web Domain + Success/Redirect Page"]
    WebPay -->|"Signed Webhook"| Hooks["/v1/webhooks/{stripe,razorpay}"]
    Hooks --> DB[("PostgreSQL (Drizzle)")]
    Services --> DB
    Services --> Cache[("Valkey (Limits / OAuth / Idempotency)")]
    MCP -->|"Append External Log"| Inbox[("mcp_inbox_items (Postgres)")]
    Mobile["Ripe Mobile App (lib/sync/)"] -->|"GET / POST ack"| Sync["/v1/sync/inbox"]
    Sync --> Inbox
```

| Component / Folder | Responsibility | Allowed Dependencies | Forbidden Dependencies |
| --- | --- | --- | --- |
| `shared/mcp.ts` | Pure types for MCP tool DTOs, inbox item shapes, checkout teaser payload, scope constants | Pure TS (`shared/api.ts`, `shared/domain.ts`) | React, RN, Expo, Node built-ins |
| `server/src/mcp/` | Streamable HTTP adapter, tool registry, OAuth 2.1 + PKCE helpers, scope checks, freemium teaser gate, safe return-URL allowlist | `shared/`, `server/src/services/`, `server/src/db/`, `zod` | `app/`, `components/`, `lib/` |
| `server/src/routes/mcpRoutes.ts` | Mounts `/mcp`, `/.well-known/oauth-*`, `/oauth/*`, and `/checkout/return` | `server/src/mcp/`, `server/src/http.ts` | Mobile-only `X-App-Attest` bypass on `/v1/*` |
| `server/src/routes/authAndSync.ts` | Adds `/v1/sync/inbox` (`GET` pending + `POST` ack) beside existing `/v1/sync/state` | `server/src/db/`, `server/src/services/` | Duplicating merge logic in routes |
| `lib/sync/` | Pulls pending `mcp_inbox_items`, merges idempotently into MMKV repos, acknowledges IDs | `shared/`, `lib/api/client.ts`, `lib/db/repositories/` | JSX, `server/`, raw `fetch` |

---

## 3. Data Flow

### A. OAuth 2.1 + PKCE Connection
1. Host discovers metadata via `GET /.well-known/oauth-protected-resource` and `GET /.well-known/oauth-authorization-server`.
2. Host redirects user to `GET /oauth/authorize` (with `code_challenge`, `code_challenge_method=S256`, `redirect_uri`, `scope`, `state`).
3. Server validates `redirect_uri` against strict exact-match allowlist and checks user session (renders minimal HTML Ripe sign-in via Better Auth / email OTP or Google/Apple + explicit scope consent screen with CSRF token).
4. On approval, server issues a 60s single-use authorization code in Valkey (`oauth:code:<sha256>`).
5. Host exchanges code at `POST /oauth/token` with `code_verifier`; server validates PKCE `S256`, mints hashed opaque access token (`1h` TTL) + rotating refresh token (`30d` TTL) stored in Postgres (`mcp_oauth_tokens`).

### B. MCP Tool Call (`freemium_funnel`)
1. Host calls `POST /mcp` with `Authorization: Bearer <mcp_access_token>`.
2. Middleware verifies hashed token in Postgres (Valkey-cached `60s`), checks revocation, enforces required OAuth scope and per-user rate limit (`mcpLimit`), and attaches `userId`.
3. Tool handler checks `MCP_ACCESS_MODE` (`freemium_funnel` default; `pro_only` kill switch) + `getUserEntitlement()` (checks `subscriptions` across `revenuecat`, `stripe`, `razorpay`, `promo`).
4. **Allowed Free tool:** Executes deterministically (barcode lookup, 1-day feasibility, macro snapshot, or structured log under `3`/week `quota_usage` counter — `0` Gemini tokens).
5. **Allowed Pro tool:** Executes existing service (reads, unlimited inbox log, deterministic swap, recalibration, or Gemini-backed coach/recipe via `beforeAiCall` + `TIER_QUOTAS`).
6. **Blocked non-Pro user on Pro tool:** Checks `getUserEntitlement()` again — confirms **not** already paid on any source — then calls `createCheckoutSession` (`Stripe` or `Razorpay` based on `user.region`) with signed short-lived return state, returning a compact structured upgrade payload (`upgradeRequired: true`, `checkoutUrl`, `planSummary`, `expiresAt`).

### C. Web Checkout & Instant Unlock
1. User explicitly clicks `checkoutUrl` (never auto-charged) → pays on Ripe's verified HTTPS domain.
2. Stripe / Razorpay calls `/v1/webhooks/stripe` or `/v1/webhooks/razorpay` (existing HMAC verification).
3. Webhook calls `upsertSubscription()` + invalidates entitlement cache in Valkey (`entitlement:<userId>`).
4. Checkout redirects to `/checkout/return` (Ripe-hosted HTML confirmation page with strictly allowlisted "Return to ChatGPT / Gemini" link + instructions to sign into Ripe mobile with the same email).
5. Next MCP call sees `isPaid: true` immediately; mobile app login/sync unlocks Pro with zero double-billing.

### D. Conflict-Safe External Write → Mobile Sync
1. MCP log tool (`log_meal`, `log_workout`) validates payload with Zod, checks idempotency key (`(user_id, idempotency_key)` unique index), inserts into `mcp_inbox_items` (`status = 'pending'`), and never mutates `user_sync_state` JSONB blobs.
2. Next time the mobile app runs `autoSync` / `cloudSync`, it calls `GET /v1/sync/inbox` **before** pushing `PUT /v1/sync/state`, merges new items into MMKV repositories by deterministic ID, then calls `POST /v1/sync/inbox/ack` to mark them `applied`.
3. Offline mobile logs stay intact; concurrent MCP logs are never overwritten by a stale full-blob push.
4. Read tools (`get_today_summary`) return `lastSyncedAt` plus any unapplied pending `mcp_inbox_items` totals so ChatGPT/Gemini reflects recent chat logs immediately!

---

## 4. Scalability & Bottlenecks (Target: 100k MAU)

- **Expected traffic:** If 10–25% of Pro users + free discovery traffic connect, peak meal-time bursts (lunch/dinner) add ~50–200 RPS of mostly lightweight reads/inbox inserts.
- **Database load:**
  - `mcp_inbox_items` indexed by `(user_id, status, created_at)` and unique `(user_id, idempotency_key)`. Small rows; purged/archived 30 days after `applied`.
  - `mcp_oauth_tokens` indexed by `access_token_hash` (unique) and `user_id` (for fast revocation on `DELETE /v1/me` / revoke-others).
- **Caching & deduplication:** Reuse Valkey for `entitlement:<userId>` (`300s`), `mcp:token:<sha256>` (`60s`), `oauth:code:<sha256>` (`60s`), and existing `lookup_cache` for barcode/recipe hits.
- **AI cost & latency:** Free MCP tier performs **`0` uncached Gemini calls**. Pro AI tools still pass through `beforeAiCall` (`TIER_QUOTAS` + `AI_DAILY_GLOBAL_LIMIT`). Deterministic tools target p95 `< 250 ms`.
- **Known bottlenecks & mitigations:**
  1. *High free-tier discovery traffic burning server CPU/DB:* Mitigated by `MCP_ACCESS_MODE=pro_only` instant kill switch, IP + per-user rate limits, and zero free LLM calls.
  2. *Open-redirect / phishing abuse via checkout return URLs:* Mitigated by strict hostname allowlist on `resolveCheckoutReturnUrl` (separate helper for MCP checkout).
  3. *Large `mcp_inbox_items` backlog for inactive mobile users:* Cap pending inbox items per user (e.g., `200` unapplied items) and prune applied items after `30d`.

---

## 5. Dev vs. Prod Pipeline & Rollout Plan

- **Dev environment:** Local Docker (`postgres`, `valkey`, `s3`), `MCP_ENABLED=true`, `MCP_ACCESS_MODE=freemium_funnel`, `EVERYONE_PRO=true` (toggle `false` locally to test free-gate + checkout links!). Test via Gemini Apps Developer Mode (`gemini.google.com/devmode`) and ChatGPT custom MCP connection over a dev HTTPS tunnel when needed.
- **Prod environment:** Coolify on Hetzner VPS + Postgres + Valkey + Cloudflare HTTPS, `AUTH_REQUIRED=true`, `EVERYONE_PRO=false`, `MCP_ENABLED=true`, `MCP_ACCESS_MODE=freemium_funnel` (flip to `pro_only` via env if abuse/cost spikes). No mobile app binary update is required for MCP reads/checkout; the inbox merge ships in a normal mobile release (`lib/sync/`).
- **Rollback plan:** Set `MCP_ENABLED=false` (returns `503` cleanly on `/mcp`) or `MCP_ACCESS_MODE=pro_only` without touching mobile `/v1/*` routes.

---

## 6. Trade-Offs Considered

| Option | Pros | Cons | Decision |
| --- | --- | --- | --- |
| **Mount `/mcp` inside `server/`** | Reuses `db`, `valkey`, `entitlements`, `billing`, `foods`, `plans` directly; zero extra deploy unit | Shares Node process pool with mobile API (mitigated by strict limits + deterministic tools) | **Chosen** |
| Separate MCP microservice | Fault isolation | Duplicates auth/DB/config/deploy pipeline before traffic justifies it | Rejected for v1 |
| Direct write to `user_sync_state` JSONB | No new table | **Data loss bug:** offline mobile full-blob `PUT /v1/sync/state` overwrites concurrent MCP logs | Rejected |
| **Append-only `mcp_inbox_items` + mobile ack** | Conflict-free, idempotent, auditable, works offline | Small additive table + mobile sync merge step | **Chosen** |
| Native OpenAI ACP / Google UCP in-chat payments | Fewer clicks | Heavy merchant/partner onboarding; separate from existing Stripe/Razorpay | Rejected for v1 |
| **External Stripe/Razorpay checkout + redirect-back** | 0% Apple/Google fee, reuses `billing.ts` + webhooks, works across ChatGPT & Gemini | One extra browser redirect | **Chosen** |

---

## 7. Architecture Decision Records (ADRs)

### ADR-001: Single Remote MCP Server over Streamable HTTP
- **Context:** OpenAI retired legacy plugins/Custom GPT Actions in favor of MCP + Apps SDK; Google Gemini supports remote MCP servers via Connected Apps.
- **Decision:** Build one Streamable HTTP `/mcp` server inside `server/` rather than separate ChatGPT/Gemini integrations.
- **Consequences:** Shared auth, tools, billing, and evals across ChatGPT, Gemini, and Claude.

### ADR-002: Conflict-Safe Inbox Over Direct JSONB Mutation
- **Context:** Ripe is local-first; `PUT /v1/sync/state` replaces full JSONB blobs (`meal_logs`, `workout_logs`).
- **Decision:** MCP mutating tools write strictly to `mcp_inbox_items`, merged by `lib/sync/` before pushing local state.
- **Consequences:** Zero silent overwrites; MCP read tools sum `user_sync_state` + pending inbox items for immediate consistency.

### ADR-003: Separate OAuth 2.1 + CSRF-Protected Browser Flow
- **Context:** `server/src/auth/auth.ts` sets `disableOriginCheck: true` and `disableCSRFCheck: true` solely for native mobile Bearer clients.
- **Decision:** Keep browser `/oauth/*` consent/authorization routes CSRF-protected with strict Origin + exact `redirect_uri` allowlisting and opaque hashed tokens (`mcp_oauth_tokens`).
- **Consequences:** Safe browser OAuth without weakening mobile Bearer auth or `X-App-Attest` on `/v1/*`.

### ADR-004: Zero-LLM Free Tier for `freemium_funnel`
- **Context:** Unmetered LLM calls from external assistants can drain Gemini quota rapidly.
- **Decision:** Free MCP users only access deterministic tools (`barcode`, `feasibility`, `today snapshot`, `3` structured logs/week). Any Gemini call requires Pro + `beforeAiCall`.
- **Consequences:** Free discovery costs near `$0` while showcasing Ripe's real value and pushing upgrades to Stripe/Razorpay web checkout.

---

## 8. Security & Verification Strategy

- **Threat model notes:** Open redirect on checkout `successUrl`/`cancelUrl`, OAuth CSRF/code-interception (PKCE `S256` mandatory), token replay/revocation on `DELETE /v1/me`, cross-user IDOR on `mcp_inbox_items` & `subscriptions`, double-billing existing RevenueCat users, quota bypass via LLM retries (idempotency keys + `quota_usage`), prompt injection through meal/product notes.
- **Verification plan:** Server integration tests (`server/test/mcp.test.ts`, `server/test/mcpOauth.test.ts`), billing redirect allowlist unit tests, mobile inbox-merge unit tests (`lib/sync/mcpInboxMerge.test.ts`), plus manual smoke test in Gemini Apps Developer Mode & ChatGPT custom MCP connection.

---

## 9. Human Review Sign-Off

- **Reviewer:** Project owner (chat approval via question prompt) · **Date:** `2026-12-25` · **Decision:** `[x] Approved` · `[ ] Revise`

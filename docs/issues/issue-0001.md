# ISSUE-0001 — ChatGPT & Gemini MCP Plugin (with Web Checkout)

- **Status:** `fixed`
- **Priority:** `P1`
- **Type:** `feat`
- **Branch:** `feat/mcp-plugin`
- **Specs:** [requirements.md](../specs/mcp-plugin/requirements.md) · [hld.md](../specs/mcp-plugin/hld.md) · [lld.md](../specs/mcp-plugin/lld.md)
- **Created:** `2026-12-25`

## Summary

Implement a single remote Streamable HTTP MCP server (`/mcp`) inside `server/` supporting ChatGPT, Google Gemini, and Claude, authenticated with OAuth 2.1 + PKCE (`S256`). Launches in `freemium_funnel` mode (narrow deterministic free tools, `3` weekly structured logs, `$0` Gemini cost) with Stripe/Razorpay web checkout upgrade links, double-billing protection against RevenueCat, and a conflict-safe `mcp_inbox_items` sync path into mobile MMKV.

## Completion (`2026-12-25`)
- **Implementation:** `shared/mcp.ts`, `0002_mcp_plugin.sql` migration applied locally, `server/src/mcp/*` (all modules `< 360` lines), `server/src/routes/mcpRoutes.ts`, `/v1/sync/inbox` + `/v1/sync/inbox/ack`, `lib/sync/mcpInboxMerge.ts`, `server/scripts/mcp/seedClients.ts` (`mcp:seed-clients -- --dev` verified idempotently), `docs/context/api.md`, inline email OTP sign-in form in `server/src/mcp/html.ts`, and Valkey fail-fast fix in `rateLimit.ts` & `oauth.ts`.
- **Verification:** `typecheck` (app + server) = 0, targeted ESLint = 0, `npm test` = `1,183/1,183`, `server` tests = `583/583` (after `authRoutes.test.ts` mock fix), `server` build = 0, `14/14` live HTTPS E2E checks over Cloudflare Tunnel + real Valkey + real Postgres.
- **Live Google Gemini + ChatGPT Connected (`AC-8`):** Both real external hosts completed full OAuth 2.1 + PKCE (`S256`) linking over Cloudflare Tunnel with active rows in `mcp_oauth_tokens`:
  - **Gemini (`ripe-gemini-dev`):** redirect `https://oauth-redirect.googleusercontent.com/r/user_bound_custom-mcp-30118c70241f2ba7d2066faf` → `POST /oauth/token 200 (10ms)` → `POST/GET /mcp 200/202 (5–10ms)`.
  - **ChatGPT (`ripe-chatgpt-dev`):** redirect `https://chatgpt.com/connector/oauth/87LPqg-IEcuy` → `POST /oauth/token 200 (10ms)` → `POST /mcp 200/202 (5–8ms)`.
- **Pre-prod note:** Replace placeholder `MCP_ALLOWED_RETURN_ORIGINS` and seed production `mcp_oauth_clients` before public launch. Local `server/.env` has sandbox `RESEND_API_KEY` (owner email only).

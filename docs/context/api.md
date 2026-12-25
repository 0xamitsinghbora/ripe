# Context: HTTP API & Contracts

Load this file when adding, changing, or debugging HTTP routes, request validation, webhooks, or the client API layer.

## Key Files
- Shared contract (types only): `shared/api.ts` (829 lines — single source of truth)
- Server app & middleware: `server/src/app.ts`
- Route modules: `server/src/routes/` (`authAndSync.ts`, `billingRoutes.ts`, `coachingRoutes.ts`, `family.ts`, `legal.ts`, `mealRoutes.ts`, `planRoutes.ts`)
- Zod schemas: `server/src/routes/requestSchemas.ts`
- Error helper: `server/src/http.ts` (`ApiError`, `readJson`, `errorHandler`)
- Client IP & proxy trust: `server/src/clientIp.ts` (`TRUSTED_PROXY=none|cloudflare|1..10`)
- Sole client HTTP wrapper: `lib/api/client.ts` (+ `responseCache.ts`, `errors.ts`, `timeout.ts`, `onlineStatus.ts`)
- Full route inventory: [`docs/architecture/schemas-and-contracts.md`](../architecture/schemas-and-contracts.md)

## Rules for Changing Any Endpoint
1. **Contract first:** Edit `shared/api.ts` first (in its own commit for multi-layer features). Both app and server `tsc --noEmit` must agree.
2. **Validate strictly with Zod:** Add/update bounded schemas in `server/src/routes/requestSchemas.ts` (max string lengths, array caps, numeric ranges, `bodyLimit` for uploads).
3. **Standard error envelope:** Always throw `new ApiError(code, message)` — returns `{ error: { code, message } }`. Never leak stack traces or raw provider errors to clients.
4. **Auth & limits:** Explicitly choose `public`, `requireAuth`, `getUserEntitlement().isPaid`, `planLimit`, and/or `beforeAiCall` (which chains auth → IP limit → global daily AI budget → per-user tier quota).
5. **Webhooks:** Keep raw-body signature verification (`verifyStripeSignature` with 300s skew check, `verifyHmacHex` with `safeEqual`, RevenueCat header secret). Webhooks are exempt from app attestation.
6. **Client calls:** Add typed methods to `lib/api/client.ts` only — never call raw `fetch` from UI or feature code. Throw `ApiRequestError` on failure; never return `null` to hide errors.
7. **Deterministic-first & caching:** Check local/server rules engines and `coalesceLookup` before calling Gemini. Cache predicates in `lib/api/responseCache.ts` must reject fallback replies.

## External Network Safety
- Any server-side fetch of a user-supplied URL (e.g., `/v1/recipes/import-url`) **must** go through `server/src/net/publicFetch.ts` (SSRF protection: blocks private/link-local/metadata/IPv4-mapped IPv6 ranges, pins resolved IP, caps redirects at 3, limits response bytes and content type).

## Remote MCP Plugin (`/mcp` + OAuth 2.1)
- Specs: [`docs/specs/mcp-plugin/requirements.md`](../specs/mcp-plugin/requirements.md), [`hld.md`](../specs/mcp-plugin/hld.md), [`lld.md`](../specs/mcp-plugin/lld.md) · Shared contracts: `shared/mcp.ts`
- Routes: `server/src/routes/mcpRoutes.ts` (`/.well-known/oauth-protected-resource`, `/.well-known/oauth-authorization-server`, `/oauth/authorize`, `/oauth/token`, `/oauth/revoke`, `/checkout/return`, `/mcp`) + `GET /v1/sync/inbox` & `POST /v1/sync/inbox/ack` in `authAndSync.ts`.
- Attestation: `/mcp` and `/oauth/*` are exempt from mobile `X-App-Attest` and enforce Bearer OAuth 2.1 tokens (`mcp_oauth_tokens`), PKCE `S256`, CSRF/Origin checks, `mcpLimit`, `oauthLimit`, and `getUserEntitlement()` double-billing checks.
- Client seeding & local live check: run `npm --prefix server run mcp:seed-clients -- --dev`, start the API with `MCP_ENABLED=true`, and connect via Gemini Apps Developer Mode (`gemini.google.com/devmode`) or ChatGPT custom MCP (`chatgpt.com/plugins` → `Add` → `Add custom MCP server`) over an HTTPS tunnel. Both hosts use per-connector callback URIs — seed the exact URI shown by the host (`https://oauth-redirect.googleusercontent.com/r/user_bound_custom-mcp-<id>` for Gemini, `https://chatgpt.com/connector/oauth/<id>` for ChatGPT).
- Prod checklist: set `AUTH_REQUIRED=true`, `EVERYONE_PRO=false`, `MCP_ENABLED=true`, `MCP_PUBLIC_BASE_URL`, `MCP_ALLOWED_RETURN_ORIGINS` (replace defaults if custom domain differs), and seed real `mcp_oauth_clients` rows via `MCP_CLIENT_ID` / `MCP_CLIENT_NAME` / `MCP_CLIENT_REDIRECT_URIS`.

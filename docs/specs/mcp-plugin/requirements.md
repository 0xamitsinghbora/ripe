# Requirements Spec — ChatGPT & Gemini MCP Plugin (with Web Checkout)

> **Status:** `Approved`
> **Issue(s):** No `ISSUE-XXXX` yet (assign in `docs/issues/TRACKER.md` when starting implementation)
> **Owner:** Engineering · **Created:** `2026-12-25` · **Last Updated:** `2026-12-25`
> **Related Docs:** [HLD](./hld.md) · [LLD](./lld.md) · [`docs/pricing/01_global_rollout_master_plan.md`](../../pricing/01_global_rollout_master_plan.md) · [`docs/architecture/schemas-and-contracts.md`](../../architecture/schemas-and-contracts.md)

---

## 1. Problem & Goal

- **Problem statement:** Users increasingly interact with their data through general AI assistants (ChatGPT and Google Gemini). At the same time, building a free "chat to estimate calories" plugin would commoditize Ripe, burn Gemini API quota, and bypass Ripe's paywall. Ripe needs a way to plug into both ChatGPT and Gemini **once** as a structured system of record that strengthens Pro retention and supports compliant web checkout upgrades without sacrificing unit economics or mobile store compliance.
- **Target user / segment:**
  - **Primary (acquisition + web upgrade):** Non-paying ChatGPT/Gemini users discovering Ripe who try narrow free tools, hit a Pro gate, and upgrade via Ripe's web checkout (Stripe / Razorpay), unlocking Pro on both the plugin and the mobile app.
  - **Secondary (retention):** Existing Ripe Pro subscribers (Phase 1 markets: AU, CA, UK, SG; Phase 2: US, UAE, Nordics; plus India passive users) who want to query their real Ripe history and log meals/workouts from ChatGPT or Gemini.
- **Proposed outcome:** A single remote **Model Context Protocol (MCP)** server exposed over Streamable HTTP (`/mcp`) inside `server/` that works across **ChatGPT** (Apps SDK / MCP), **Google Gemini** (Connected Apps / Developer Mode), and Claude. It authenticates users via **OAuth 2.1 + PKCE**, reuses Ripe's existing deterministic engines and Zod-validated services, writes external logs through a conflict-safe inbox/merge path (never clobbering offline MMKV state), and gates Pro tools with an explicit **Stripe / Razorpay web checkout link + redirect back** flow that never double-bills existing mobile subscribers or violates App Store / Play Store anti-steering rules.
- **Out of scope (v1):**
  - Native in-chat payment protocols (OpenAI Instant Checkout / ACP, Google UCP / AP2) — external web checkout redirect only in v1.
  - Interactive MCP Apps UI widgets (`@modelcontextprotocol/ext-apps` inline macro rings / swap pickers) — v2 after v1 auth, sync, and billing are validated.
  - Exposing raw photo uploads / camera plate analysis or skin routine photos over MCP.
  - Replacing the mobile app or exposing unauthenticated/free full Gemini coaching wrappers.
  - Linking to or advertising the ChatGPT/Gemini web checkout from inside the iOS or Android app.
  - Building this before Phase 1 mobile funnel validation gates are met (unless prioritized explicitly by product).

---

## 2. Functional Requirements

| ID | Priority | Requirement | Affected Layer (`shared` / `server` / `lib` / `app`) |
| --- | --- | --- | --- |
| FR-1 | Must | **Single remote MCP endpoint (`POST/GET/DELETE /mcp`)**: Implement Streamable HTTP MCP transport inside `server/` exposing strictly bounded, Zod-validated tools reusing existing domain services (`shared/` + `server/src/services/`). No duplicated business logic. | `shared`, `server` |
| FR-2 | Must | **OAuth 2.1 + PKCE authentication**: Expose OAuth authorization, token exchange (PKCE required), token refresh, revocation, and consent UI endpoints backed by Better Auth / Ripe `user.id`. Issue short-lived access tokens scoped strictly (`nutrition:read`, `nutrition:write`, `plans:read`, `billing:checkout`). Do **not** disable origin/CSRF checks on browser OAuth endpoints. | `server` |
| FR-3 | Must | **Core v1 MCP tool set (deterministic-first)**: Expose a lean, high-value tool set grounded in the user's Ripe account: (a) read today's targets, macro summary, and recent logs; (b) log a meal from text; (c) log a workout from text; (d) deterministic meal swap (`POST /v1/plans/meal/swap` logic); (e) barcode lookup (`GET /v1/foods/barcode/:code` logic); (f) packaged product check / prebuilt recipe lookup; (g) optional Pro-only coach/recalibration query. | `shared`, `server` |
| FR-4 | Must | **Conflict-safe local-first write path**: External writes from ChatGPT/Gemini (e.g., logged meals, logged workouts) must **not** blindly overwrite `user_sync_state` JSONB blobs (`meal_logs`, `workout_logs`), because offline mobile devices push full blobs on sync. Persist external mutations in an append-only server-side inbox (or versioned patch ledger) that the mobile app merges idempotently into MMKV on next sync and acknowledges. | `shared`, `server`, `lib` |
| FR-5 | Must | **Freemium funnel monetization & tier gating (launch mode: `freemium_funnel`)**: Launch with narrow deterministic **Free** tools designed to show Ripe's structured value without burning Gemini quota (barcode lookup, 1-day feasibility check, today's macro summary snapshot, and strictly capped weekly text-free/structured logs — e.g., 3 logs/week). Gate high-value features behind **Ripe Pro** (full history & trends, adaptive TDEE/body recalibration, 7-day meal plan & sync, unlimited meal/workout logging, deterministic swaps beyond teaser cap, AI coach/recipe generation). Keep mode configurable via env flag (`pro_only` fallback) as a cost/abuse kill switch. | `shared`, `server` |
| FR-6 | Must | **External web checkout + redirect-back flow**: When an authenticated non-Pro user invokes a Pro-gated tool (or explicitly asks to upgrade), return a structured upgrade response containing a **short-lived, signed checkout URL** generated server-side via `createCheckoutSession` (`server/src/services/billing.ts`, Stripe or Razorpay based on `user.region`). Support redirecting the user back to the active ChatGPT/Gemini conversation after successful payment via a strictly allowlisted return URL. | `server` |
| FR-7 | Must | **Double-billing prevention & single source of truth**: Before generating any web checkout link, check `getUserEntitlement()` (`subscriptions` table across `revenuecat`, `stripe`, `razorpay`, `promo`). If the user already has an active/trialing/grace subscription from **any** source (including Apple/Google IAP via RevenueCat), do **not** create a Stripe/Razorpay checkout session — return current subscription status and management guidance instead. | `server` |
| FR-8 | Must | **Explicit human confirmation for mutations & payments**: Mark mutating tools (meal/workout logging, swap commit, status updates) with clear MCP annotations so host clients prompt user confirmation where supported. Never auto-charge or silently initiate a payment; checkout always requires an explicit user click to open Ripe's verified HTTPS web checkout domain. | `server` |
| FR-9 | Must | **App attestation separation**: Keep `X-App-Attest` / `X-Play-Integrity` enforcement intact on mobile `/v1/*` routes. Exempt `/mcp` and OAuth browser endpoints from device attestation while enforcing strict OAuth token verification, per-user rate limits, `TIER_QUOTAS`, and `AI_DAILY_GLOBAL_LIMIT`. | `server` |
| FR-10 | Should | **Webhook → instant Pro unlock across plugin & mobile**: Reuse existing `/v1/webhooks/stripe` and `/v1/webhooks/razorpay` handlers so completed web checkout immediately activates `subscriptions` for `user_id`, unlocks Pro on the very next MCP tool call, and unlocks Pro when the user signs into the iOS/Android app. | `server` (existing) |
| FR-11 | Should | **Read-only scope & family safety**: Support read-only connections (users can grant `nutrition:read` without `nutrition:write`). Do not expose other family members' private health/meal logs or invite-code mutation tools in v1. | `server` |
| FR-12 | Should | **Clear checkout success/cancel web landing page**: Minimal hosted web page on Ripe's verified domain showing payment confirmation, a "Back to ChatGPT / Gemini" deep-link/redirect button (only to allowlisted origins), and instructions to sign into the Ripe mobile app with the same email to access Pro. | `server` (or web checkout host) |

### User Flows & Edge Cases
- **Happy path (Pro-only companion):** User signs into Ripe Pro on mobile → opens ChatGPT or Gemini → adds Ripe Connected App / MCP → completes OAuth 2.1 + PKCE sign-in using their Ripe account → asks *"What macros do I have left today, and swap my dinner for something quicker?"* → MCP returns real targets + deterministic swap → user logs a meal → pending inbox item merges cleanly into mobile MMKV on next sync.
- **Happy path (Web checkout upgrade from plugin):** Free user connects Ripe in ChatGPT/Gemini → hits a Pro-gated tool → MCP checks `getUserEntitlement()` (free) → creates signed Stripe/Razorpay checkout link bound to `user_id` → user clicks link, pays on Ripe's verified HTTPS domain → webhook updates `subscriptions` → success page redirects back to ChatGPT/Gemini → next tool call succeeds as Pro → signing into iOS/Android app unlocks Pro with zero duplicate purchase.
- **User already paying via RevenueCat (iOS/Android):** MCP sees active `source: "revenuecat"` entitlement → never offers Stripe/Razorpay checkout link → unlocks Pro tools immediately.
- **Offline mobile app + concurrent MCP log:** User logs lunch via ChatGPT while phone is in airplane mode → meal sits in server pending inbox → phone reconnects and runs sync → merges inbox item by unique ID without losing offline phone logs or letting phone's full-blob `PUT /v1/sync/state` erase the MCP log.
- **Cancelled / abandoned checkout:** Checkout link expires cleanly; user remains on free tier; no partial entitlement granted (only verified webhooks grant Pro).
- **Local-only MMKV data not yet synced:** Tool response explicitly notes the `lastSyncedAt` timestamp (e.g., *"Data as of last mobile sync"*) so the host LLM does not hallucinate missing today's entries.
- **Timezone & quota day key:** Uses server-side `user.region` day key (never trusts host LLM-supplied timezone to reset daily limits).
- **Duplicate tool invocation (LLM retry):** Mutating log tools accept/derive an idempotency key so retried MCP calls do not log the same meal twice.
- **Entitlement & quota behavior:** `EVERYONE_PRO=true` strictly dev-only; prod enforces `AUTH_REQUIRED=true` and `EVERYONE_PRO=false`. Any Gemini-backed tool still passes through `beforeAiCall` + `TIER_QUOTAS` + `AI_DAILY_GLOBAL_LIMIT`.

---

## 3. Non-Functional Requirements (NFRs)

Reference baseline targets in [`docs/architecture/HLD.md`](../../architecture/HLD.md) (100k MAU target architecture).

| Category | Target / Constraint | Notes |
| --- | --- | --- |
| **Scale** | Support up to 10–25% of Pro MAU connected (bursts at meal times) | Reuse Valkey for OAuth codes, rate limits, entitlement cache (`300s` TTL), and idempotency keys. |
| **Latency** | Deterministic MCP tools p95 `< 250 ms` · AI-backed tools p95 `< 3.5 s` | Host LLM handles conversational reasoning; Ripe returns compact structured JSON (no verbose prose). |
| **Availability** | Graceful degradation when Gemini or Valkey is down | Read/swap/barcode/inbox-write tools keep working when Gemini is unavailable. |
| **AI Cost Budget** | `$0` Gemini cost for read, swap, barcode, and structured direct-log tools; bounded by `TIER_QUOTAS` for text-parse / coach / recipe fallback | Host assistant (ChatGPT/Gemini) pays for reasoning tokens. Never expose unmetered Gemini calls over MCP. |
| **Performance (Mobile)** | Minimal delta on app sync | Inbox merge runs during existing sync cycle using single-pass MMKV writes. |
| **Observability** | Consent-gated PostHog events (`mcp_connected`, `mcp_tool_called`, `mcp_checkout_created`, `mcp_checkout_completed`) + Sentry tags (`surface: "mcp"`, tool name, error code) | Never log OAuth tokens, raw health notes, or full user meal descriptions in plain server logs. |

---

## 4. Business Constraints

- **Monetization & store policy compliance (critical):**
  - **Purchases initiated inside ChatGPT/Gemini** use Ripe's own **Stripe / Razorpay web checkout** (0% Apple/Google commission; Ripe is Merchant of Record and handles taxes, receipts, refunds, and chargebacks on web).
  - **Purchases initiated inside iOS / Android apps** remain on **RevenueCat (Apple IAP / Google Play)**.
  - **Strict anti-steering rule:** The iOS/Android app must **not** contain links, copy, or nudges telling users to buy Ripe Pro via ChatGPT/Gemini or external web checkout to save fees. Only neutral account sign-in/sync (*"Sign in to access your Pro subscription"*) is allowed.
- **Timing / sequencing:** Recommended **after** Phase 1 mobile funnel validation gates in [`docs/pricing/01_global_rollout_master_plan.md`](../../pricing/01_global_rollout_master_plan.md) (Trial Start `>= 10%`, Trial-to-Paid `>= 35%`, D14 Retention `>= 25%`), since MCP plugins are primarily a **retention moat and web-margin differentiator** rather than a standalone top-of-funnel acquisition channel.
- **Regional / cultural rules:** Reuse regional pricing/currency SKUs (`shared/pricing/catalog.ts`): Stripe for global markets (incl. optional US HSA/FSA web flow in Phase 2), Razorpay (UPI/INR) for India.
- **Platform parity:** One MCP server serves both ChatGPT and Gemini across web/mobile/desktop; mobile inbox merge must work identically on Android and iOS.
- **Dev vs. Prod separation:** Test locally with Docker (`postgres`, `valkey`, `s3`), `EVERYONE_PRO=true` (dev only), and Gemini Apps Developer Mode (`gemini.google.com/devmode`) / ChatGPT custom MCP test connection. Prod requires `AUTH_REQUIRED=true`, `EVERYONE_PRO=false`, HTTPS, `VALKEY_URL`, and real webhook secrets.
- **Dependencies:** Implementing `/mcp` and OAuth 2.1 will likely require approved npm dependencies (e.g., `@modelcontextprotocol/sdk` and/or Better Auth's OAuth provider plugin). **No dependency may be installed without explicit justification and human approval** during LLD review.

---

## 5. Security & Safety Requirements

- [ ] **OAuth 2.1 + PKCE enforced:** Mandatory PKCE (`S256`), exact redirect URI allowlist, short-lived access tokens, refresh token rotation, and token revocation on account deletion (`DELETE /v1/me`) and password/session revocation (`POST /v1/auth/sessions/revoke-others`).
- [ ] **Browser CSRF & origin protection:** Restore/enforce strict Origin and CSRF checks on all OAuth consent and authorization web routes (never inherit mobile `disableOriginCheck: true` / `disableCSRFCheck: true` from `server/src/auth/auth.ts`).
- [ ] **Checkout URL & redirect hardening:**
  - Never accept a raw `userId` query param on checkout URLs; bind checkout session server-side to the OAuth-authenticated `user.id` with a signed, short-lived token.
  - Tighten `resolveCheckoutReturnUrl` in `server/src/services/billing.ts` so MCP `successUrl` / `cancelUrl` accept **only** allowlisted origins (Ripe's verified web domain, `ripe://`, and approved ChatGPT/Gemini return hosts) — prevent open redirects.
- [ ] **Cross-user isolation & minimal scopes:** Every DB read/write scopes strictly by the OAuth token's `userId` (`user_sync_state`, `subscriptions`, `mcp_inbox`, `quota_usage`). Enforce minimal scopes (`nutrition:read` vs `nutrition:write` vs `billing:checkout`).
- [ ] **Rate limiting & AI quota enforcement:** Dedicated IP + per-user MCP rate limits, plus `beforeAiCall` (tier quota + `AI_DAILY_GLOBAL_LIMIT`) on any tool that invokes Gemini.
- [ ] **Input validation & size bounds:** Strict Zod schemas on every MCP tool input (max string lengths, date ranges, array caps, numeric bounds); reject oversized payloads.
- [ ] **Prompt-injection & data privacy:** Treat all external strings passed by host LLMs (meal descriptions, notes, product names) as untrusted input — delimit clearly when forwarded to Gemini, sanitize returned fields so Ripe data cannot inject instructions back into the host assistant, and return minimal necessary health data (exclude raw emails/tokens/secrets).
- [ ] **Secrets handling:** No OAuth signing keys, webhook secrets, or Stripe/Razorpay keys in logs or client bundles. Document all new env vars in `.env.example` and `server/.env.example`.
- [ ] **Webhook integrity:** Reuse raw-body signature verification (`verifyStripeSignature` with 300s skew check, `verifyHmacHex` with `safeEqual`). Never unlock Pro from a client redirect/query param.

---

## 6. Measurable Success Criteria

| Metric | Baseline | Target | Measurement Source |
| --- | --- | --- | --- |
| Pro subscriber MCP adoption | `0%` | `>= 10%` of active Pro power users connect within 60 days of launch | PostHog (`mcp_connected`) |
| Retention lift (connected vs. unconnected Pro) | Baseline Pro D30/D90 | `+5–10%` relative retention lift for connected users | PostHog + `subscriptions` |
| Web checkout conversion from free-teaser gates | `0%` | `>= 3–5%` checkout completion on hit-paywall prompts | Stripe/Razorpay + PostHog (`mcp_checkout_completed`) |
| Double-billing incidents | `0` | `0` users billed on both RevenueCat and Stripe/Razorpay simultaneously | DB audit on `subscriptions` |
| Sync data-loss incidents (MCP log overwritten by offline mobile push) | `0` | `0` lost logs in concurrent offline-sync tests | Server + client integration tests |
| Incremental Gemini API cost per connected user | N/A | `< 10%` of normal mobile AI cost/MAU (majority deterministic) | `ai_usage_ledger` |

---

## 7. Open Questions

- [x] **Launch mode:** **Decided (`2026-12-25`):** Launch with **Mode B (`freemium_funnel`)** — narrow deterministic free teasers → Stripe/Razorpay web checkout upgrade (with `pro_only` env flag kept as an abuse/cost kill switch).
- [ ] **Exact free-tier weekly log cap:** Confirm exact teaser cap (proposed default: `3` structured logs/week, `0` uncached Gemini calls on free MCP tier) and whether existing mobile free-tier quotas share the same counter (`quota_usage`). *(Owner: Product · Before LLD)*
- [ ] **Redirect-back domain allowlist:** Confirm Ripe's production web checkout domain (e.g., `https://ripe.app` / `https://checkout.<domain>`) and exact return URLs required by ChatGPT Apps SDK and Gemini Connected Apps. *(Owner: Product/Infra · Before LLD)*
- [ ] **US HSA/FSA on web checkout:** Should Phase 2 HSA/FSA eligibility (TrueMed/Flex) also be surfaced on MCP-originated US annual web checkouts? *(Owner: Product · Phase 2)*
- [ ] **Public directory listing & legal/privacy review:** Health/diet data shared with third-party AI hosts requires updated privacy policy copy and explicit OAuth consent wording. *(Owner: Product/Legal · Before public submission)*
- [ ] **Dependency approval:** Confirm `@modelcontextprotocol/sdk` and Better Auth OAuth provider plugin (or minimal hand-rolled OAuth 2.1 module) during HLD/LLD. *(Owner: Engineering · Before LLD)*

---

## 8. Human Validation (Mandatory Before HLD / Implementation)

> **Hard gate:** Do **not** begin HLD/LLD implementation or write application code until a human signs off below.

- **Reviewer:** Project owner (chat approval: `"yeah go ahead"`)
- **Decision:** `[x] Approved` · `[ ] Approved with changes` · `[ ] Needs revision`
- **Date:** `2026-12-25`
- **Notes / Constraints Confirmed:** Launch mode locked to **Mode B (`freemium_funnel`)** with `pro_only` kill switch. Finalize exact weekly free log cap (default `3`/week), redirect-back domain allowlist, and npm dependency approval (`@modelcontextprotocol/sdk` + OAuth provider module) before starting implementation.
